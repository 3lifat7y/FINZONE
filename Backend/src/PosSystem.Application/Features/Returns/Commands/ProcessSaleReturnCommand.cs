using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Returns.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Returns.Commands;

public record ProcessSaleReturnCommand(
    int SalesInvoiceId,
    string RefundPaymentMethod,
    string? Reason,
    List<ProcessReturnItemInput> Items) : IRequest<SaleReturnResultDto>;

public class ProcessSaleReturnCommandValidator : AbstractValidator<ProcessSaleReturnCommand>
{
    public ProcessSaleReturnCommandValidator()
    {
        RuleFor(x => x.SalesInvoiceId)
            .GreaterThan(0)
            .WithMessage("Valid sales invoice ID is required.");

        RuleFor(x => x.RefundPaymentMethod)
            .NotEmpty().WithMessage("Refund payment method is required.")
            .Must(m => PaymentMethod.All.Contains(m))
            .WithMessage("Supported refund payment methods: Cash, ElectronicWallet.");

        RuleFor(x => x.Items)
            .NotNull().WithMessage("Return items list is required.")
            .Must(items => items != null && items.Any())
            .WithMessage("At least one return item must be provided.");

        When(x => x.Items != null && x.Items.Any(), () =>
        {
            RuleForEach(x => x.Items).ChildRules(item =>
            {
                item.RuleFor(i => i.SalesInvoiceItemId)
                    .GreaterThan(0)
                    .WithMessage("Valid sales invoice item ID is required.");

                item.RuleFor(i => i.QuantityReturned)
                    .GreaterThan(0)
                    .WithMessage("Quantity returned must be greater than zero.");
            });
        });
    }
}

public class ProcessSaleReturnCommandHandler : IRequestHandler<ProcessSaleReturnCommand, SaleReturnResultDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IInventoryService _inventoryService;
    private readonly IReturnInvoiceNumberGenerator _returnNumberGenerator;
    private readonly ICurrentUserService _currentUserService;

    public ProcessSaleReturnCommandHandler(
        IApplicationDbContext context,
        IInventoryService inventoryService,
        IReturnInvoiceNumberGenerator returnNumberGenerator,
        ICurrentUserService currentUserService)
    {
        _context = context;
        _inventoryService = inventoryService;
        _returnNumberGenerator = returnNumberGenerator;
        _currentUserService = currentUserService;
    }

    public async Task<SaleReturnResultDto> Handle(ProcessSaleReturnCommand request, CancellationToken cancellationToken)
    {
        await using var transaction = await _context.BeginTransactionAsync(cancellationToken);
        try
        {
            var invoice = await _context.SalesInvoices
                .Include(i => i.Items)
                .Include(i => i.Customer)
                .FirstOrDefaultAsync(i => i.Id == request.SalesInvoiceId && !i.IsDeleted, cancellationToken);

            if (invoice == null)
            {
                throw new EntityNotFoundException(nameof(SalesInvoice), request.SalesInvoiceId);
            }

            if (invoice.Status != SalesInvoiceStatus.Completed)
            {
                throw new BusinessRuleValidationException("INVOICE_NOT_COMPLETED", "Cannot return items from a sales invoice that is not completed.");
            }

            // Retrieve previously returned quantities for this invoice's items
            var previousReturns = await _context.ReturnItems
                .Where(ri => ri.Return!.SalesInvoiceId == invoice.Id)
                .GroupBy(ri => ri.SalesInvoiceItemId)
                .Select(g => new
                {
                    SalesInvoiceItemId = g.Key,
                    TotalReturned = g.Sum(x => x.QuantityReturned)
                })
                .ToDictionaryAsync(x => x.SalesInvoiceItemId, x => x.TotalReturned, cancellationToken);

            var invoiceItemsMap = invoice.Items.ToDictionary(i => i.Id);

            // Group requested items in case client sent duplicate line entries
            var requestedAggregated = request.Items
                .GroupBy(i => i.SalesInvoiceItemId)
                .Select(g => new
                {
                    SalesInvoiceItemId = g.Key,
                    QuantityReturned = g.Sum(x => x.QuantityReturned)
                })
                .ToList();

            foreach (var req in requestedAggregated)
            {
                if (!invoiceItemsMap.TryGetValue(req.SalesInvoiceItemId, out var originalItem))
                {
                    throw new BusinessRuleValidationException(
                        "INVALID_INVOICE_ITEM",
                        $"Invoice item with ID {req.SalesInvoiceItemId} does not belong to invoice {invoice.InvoiceNumber}.");
                }

                var alreadyReturned = previousReturns.TryGetValue(req.SalesInvoiceItemId, out var returnedCount) ? returnedCount : 0;
                var eligibleQty = originalItem.QuantitySold - alreadyReturned;

                if (req.QuantityReturned > eligibleQty)
                {
                    throw new BusinessRuleValidationException(
                        "OVER_RETURN_PREVENTED",
                        $"Return quantity ({req.QuantityReturned}) exceeds eligible return quantity ({eligibleQty}) for product '{originalItem.ProductNameSnapshot}'.");
                }
            }

            var returnNumber = await _returnNumberGenerator.GenerateReturnNumberAsync(cancellationToken);
            var cashierUserId = _currentUserService.UserId ?? 1;
            var now = DateTime.UtcNow;

            var returnEntity = new Return(
                returnNumber,
                invoice.Id,
                cashierUserId,
                now,
                request.RefundPaymentMethod,
                request.Reason);

            foreach (var req in requestedAggregated)
            {
                var originalItem = invoiceItemsMap[req.SalesInvoiceItemId];
                returnEntity.AddItem(
                    originalItem.Id,
                    originalItem.ProductId,
                    originalItem.ProductNameSnapshot,
                    req.QuantityReturned,
                    originalItem.SellingPricePerUnit);

                // Increment stock atomically
                await _inventoryService.InitializeOrIncrementStockAsync(originalItem.ProductId, req.QuantityReturned, cancellationToken);
            }

            var totalReturnValue = returnEntity.TotalRefundAmount;
            decimal balanceReduction = 0m;
            decimal cashRefund = 0m;

            if (invoice.RemainingAmount > 0)
            {
                balanceReduction = Math.Min(invoice.RemainingAmount, totalReturnValue);
                invoice.ApplyReturnRefund(balanceReduction);
                cashRefund = totalReturnValue - balanceReduction;
            }
            else
            {
                cashRefund = totalReturnValue;
            }

            // Automatically reduce customer's debt by the unpaid portion of the returned amount (superseding DEC-08)
            if (invoice.CustomerId.HasValue && balanceReduction > 0)
            {
                var customer = invoice.Customer ?? await _context.Customers
                    .FirstOrDefaultAsync(c => c.Id == invoice.CustomerId.Value, cancellationToken);
                customer?.AdjustBalance(-balanceReduction);
            }

            _context.Returns.Add(returnEntity);
            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return new SaleReturnResultDto(
                returnEntity.Id,
                returnEntity.ReturnNumber,
                invoice.Id,
                invoice.InvoiceNumber,
                returnEntity.TotalRefundAmount,
                cashRefund,
                balanceReduction,
                returnEntity.RefundPaymentMethod,
                returnEntity.ReturnDateUtc,
                returnEntity.Items.Count,
                returnEntity.Reason);
        }
        catch
        {
            await transaction.RollbackAsync(cancellationToken);
            throw;
        }
    }
}
