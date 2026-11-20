using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Pos.Commands.CompleteSale;

public record CompleteSaleCommand(
    int DraftInvoiceId,
    List<PaymentInput>? Payments = null) : IRequest<CompleteSaleResultDto>;

public class CompleteSaleCommandValidator : AbstractValidator<CompleteSaleCommand>
{
    public CompleteSaleCommandValidator()
    {
        RuleFor(x => x.DraftInvoiceId).GreaterThan(0).WithMessage("Valid draft invoice ID is required.");

        When(x => x.Payments != null && x.Payments.Any(), () =>
        {
            RuleForEach(x => x.Payments).ChildRules(p =>
            {
                p.RuleFor(x => x.Amount).GreaterThan(0).WithMessage("Payment amount must be greater than zero.");
                p.RuleFor(x => x.PaymentMethod)
                    .NotEmpty().WithMessage("Payment method is required.")
                    .Must(m => PaymentMethod.All.Contains(m))
                    .WithMessage("Supported payment methods: Cash, ElectronicWallet.");
            });
        });
    }
}

public class CompleteSaleCommandHandler : IRequestHandler<CompleteSaleCommand, CompleteSaleResultDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IInventoryService _inventoryService;
    private readonly ICurrentUserService _currentUserService;

    public CompleteSaleCommandHandler(
        IApplicationDbContext context,
        IInventoryService inventoryService,
        ICurrentUserService currentUserService)
    {
        _context = context;
        _inventoryService = inventoryService;
        _currentUserService = currentUserService;
    }

    public async Task<CompleteSaleResultDto> Handle(CompleteSaleCommand request, CancellationToken cancellationToken)
    {
        await using var transaction = await _context.BeginTransactionAsync(cancellationToken);
        try
        {
            var invoice = await _context.SalesInvoices
                .Include(i => i.Items)
                .Include(i => i.Payments)
                .Include(i => i.Customer)
                .FirstOrDefaultAsync(i => i.Id == request.DraftInvoiceId, cancellationToken);

            if (invoice == null)
            {
                throw new EntityNotFoundException(nameof(SalesInvoice), request.DraftInvoiceId);
            }

            if (invoice.Status != SalesInvoiceStatus.Draft)
            {
                throw new BusinessRuleValidationException("INVOICE_ALREADY_COMPLETED", "Invoice is already completed.");
            }

            if (!invoice.Items.Any())
            {
                throw new BusinessRuleValidationException("CANNOT_COMPLETE_EMPTY_INVOICE", "Cannot complete a sales invoice without line items.");
            }

            // Validate initial payment sum does not exceed total amount
            var initialPayments = request.Payments ?? new List<PaymentInput>();
            var totalInitialPayment = initialPayments.Sum(p => p.Amount);
            if (totalInitialPayment > invoice.TotalAmount)
            {
                throw new BusinessRuleValidationException("OVERPAYMENT_NOT_ALLOWED", "Total payments cannot exceed invoice total amount.");
            }

            var cashierUserId = _currentUserService.UserId ?? 1;
            var now = DateTime.UtcNow;

            // 1. Duplicate line aggregation pipeline & Atomic stock deduction (Decisions 04 & 05)
            var stockDeductions = invoice.Items
                .GroupBy(i => i.ProductId)
                .Select(g => new StockDeductionItem(g.Key, g.Sum(x => x.QuantitySold)))
                .ToList();

            await _inventoryService.DeductStockAtomicAsync(stockDeductions, cancellationToken);

            // 2. Transition invoice state to Completed & freeze historical purchase cost
            var itemsWithoutCost = invoice.Items.Where(i => !i.UnitPurchaseCost.HasValue).ToList();
            if (itemsWithoutCost.Any())
            {
                var pids = itemsWithoutCost.Select(i => i.ProductId).Distinct().ToList();
                var products = await _context.Products
                    .Where(p => pids.Contains(p.Id))
                    .ToDictionaryAsync(p => p.Id, cancellationToken);

                foreach (var item in itemsWithoutCost)
                {
                    if (products.TryGetValue(item.ProductId, out var product))
                    {
                        item.SetUnitPurchaseCost(product.DefaultPurchasePrice);
                    }
                }
            }

            invoice.Complete(now, cashierUserId);

            // 3. Record initial payment tenders (if tendered at checkout)
            foreach (var payment in initialPayments)
            {
                invoice.AddPayment(payment.Amount, payment.PaymentMethod, cashierUserId, now);
            }

            // 4. Update customer outstanding balance if credit sale (RemainingAmount > 0) (superseding DEC-08)
            if (invoice.CustomerId.HasValue && invoice.RemainingAmount > 0)
            {
                var customer = invoice.Customer ?? await _context.Customers
                    .FirstOrDefaultAsync(c => c.Id == invoice.CustomerId.Value, cancellationToken);

                customer?.AdjustBalance(invoice.RemainingAmount);
            }

            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return new CompleteSaleResultDto(
                invoice.Id,
                invoice.InvoiceNumber,
                invoice.TotalAmount,
                invoice.PaidAmount,
                invoice.RemainingAmount,
                invoice.Status,
                invoice.PaymentStatus,
                invoice.CompletedAtUtc!.Value);
        }
        catch
        {
            await transaction.RollbackAsync(cancellationToken);
            throw;
        }
    }
}
