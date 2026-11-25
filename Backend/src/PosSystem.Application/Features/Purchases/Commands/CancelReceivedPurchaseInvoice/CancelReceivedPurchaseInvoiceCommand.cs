using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Purchases.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Purchases.Commands.CancelReceivedPurchaseInvoice;

public record CancelReceivedPurchaseInvoiceCommand(
    int Id,
    string? CancellationReason = null) : IRequest<PurchaseInvoiceDto>;

public class CancelReceivedPurchaseInvoiceCommandValidator : AbstractValidator<CancelReceivedPurchaseInvoiceCommand>
{
    public CancelReceivedPurchaseInvoiceCommandValidator()
    {
        RuleFor(x => x.Id).GreaterThan(0).WithMessage("Valid purchase invoice ID is required.");
        RuleFor(x => x.CancellationReason).MaximumLength(250).WithMessage("Cancellation reason cannot exceed 250 characters.");
    }
}

public class CancelReceivedPurchaseInvoiceCommandHandler : IRequestHandler<CancelReceivedPurchaseInvoiceCommand, PurchaseInvoiceDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;

    public CancelReceivedPurchaseInvoiceCommandHandler(
        IApplicationDbContext context,
        ICurrentUserService currentUserService)
    {
        _context = context;
        _currentUserService = currentUserService;
    }

    public async Task<PurchaseInvoiceDto> Handle(CancelReceivedPurchaseInvoiceCommand request, CancellationToken cancellationToken)
    {
        var currentUserId = _currentUserService.UserId ?? 1;

        var invoice = await _context.PurchaseInvoices
            .Include(p => p.Supplier)
            .Include(p => p.Items)
            .FirstOrDefaultAsync(p => p.Id == request.Id, cancellationToken);

        if (invoice == null)
        {
            throw new EntityNotFoundException(nameof(PurchaseInvoice), request.Id);
        }

        if (invoice.Status != PosSystem.Domain.Constants.PurchaseInvoiceStatus.Received)
        {
            throw new BusinessRuleValidationException(
                "INVOICE_NOT_CANCELLABLE",
                $"Only Received purchase invoices can be cancelled. Current status is '{invoice.Status}'.");
        }

        var now = DateTime.UtcNow;

        // 1. Invariant check: Verify all items (by Product + Variant) can be reversed without negative inventory (Decision 06)
        var productIds = invoice.Items.Select(i => i.ProductId).Distinct().ToList();
        var inventoryList = await _context.InventoryItems
            .Where(i => productIds.Contains(i.ProductId))
            .ToListAsync(cancellationToken);

        var requestedByKey = invoice.Items
            .GroupBy(i => (i.ProductId, i.ProductVariantId))
            .Select(g => new { g.Key, Quantity = g.Sum(x => x.Quantity), Name = g.First().ProductNameSnapshot })
            .ToList();

        foreach (var req in requestedByKey)
        {
            var inv = inventoryList.FirstOrDefault(i => i.ProductId == req.Key.ProductId && i.ProductVariantId == req.Key.ProductVariantId);
            if (inv == null || inv.AvailableQuantity < req.Quantity)
            {
                var available = inv?.AvailableQuantity ?? 0;
                throw new BusinessRuleValidationException(
                    "NEGATIVE_STOCK_PREVENTED",
                    $"Cannot cancel purchase invoice: reversing {req.Quantity} units of '{req.Name}' would result in negative stock. Current available: {available}.");
            }
        }

        // Verify serial units from this purchase haven't been sold
        var serialUnits = await _context.InventorySerialUnits
            .Where(s => s.PurchaseInvoiceId == invoice.Id)
            .ToListAsync(cancellationToken);
        if (serialUnits.Any(s => s.Status == PosSystem.Domain.Constants.SerialUnitStatus.Sold))
        {
            throw new BusinessRuleValidationException(
                "SERIAL_ALREADY_SOLD",
                "لا يمكن إلغاء فاتورة التوريد بعد بيع أحد الأجهزة المسلسلة المرتبطة بها.");
        }

        // Reverse batches from this purchase
        var batches = await _context.InventoryBatches
            .Where(b => b.PurchaseInvoiceId == invoice.Id)
            .ToListAsync(cancellationToken);
        foreach (var batch in batches)
        {
            batch.ReverseOnPurchaseCancel(batch.RemainingQuantity);
            batch.IsDeleted = true;
            batch.DeletedAtUtc = now;
        }

        foreach (var serialUnit in serialUnits)
        {
            serialUnit.IsDeleted = true;
            serialUnit.DeletedAtUtc = now;
        }

        // 2. Perform atomic reversal of stock
        foreach (var req in requestedByKey)
        {
            var inv = inventoryList.First(i => i.ProductId == req.Key.ProductId && i.ProductVariantId == req.Key.ProductVariantId);
            inv.Decrement(req.Quantity, now);
        }

        // 3. Mark invoice as Cancelled with audit
        invoice.Cancel(currentUserId, request.CancellationReason, now);
        await _context.SaveChangesAsync(cancellationToken);

        return new PurchaseInvoiceDto(
            invoice.Id,
            invoice.InvoiceNumber,
            invoice.SupplierId,
            invoice.Supplier?.Name ?? string.Empty,
            invoice.InvoiceDate,
            invoice.TotalAmount,
            invoice.Status,
            invoice.ReceivedAtUtc,
            invoice.CancelledAtUtc,
            invoice.CancelledByUserId,
            invoice.CancellationReason,
            invoice.CreatedAtUtc,
            invoice.Items.Select(i => PurchaseItemMapper.ToDto(i)).ToList());
    }
}
