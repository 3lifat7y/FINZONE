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

        // 1. Invariant check: Verify all items can be reversed without negative inventory (Decision 06)
        var productIds = invoice.Items.Select(i => i.ProductId).Distinct().ToList();
        var inventoryItems = await _context.InventoryItems
            .Where(i => productIds.Contains(i.ProductId))
            .ToDictionaryAsync(i => i.ProductId, cancellationToken);

        foreach (var item in invoice.Items)
        {
            if (!inventoryItems.TryGetValue(item.ProductId, out var inv) || inv.AvailableQuantity < item.Quantity)
            {
                var available = inventoryItems.TryGetValue(item.ProductId, out var existing) ? existing.AvailableQuantity : 0;
                throw new BusinessRuleValidationException(
                    "NEGATIVE_STOCK_PREVENTED",
                    $"Cannot cancel purchase invoice: reversing {item.Quantity} units of '{item.ProductNameSnapshot}' would result in negative stock. Current available: {available}.");
            }
        }

        // 2. Perform atomic reversal of stock
        foreach (var item in invoice.Items)
        {
            var inv = inventoryItems[item.ProductId];
            inv.Decrement(item.Quantity, now);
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
            invoice.Items.Select(i => new PurchaseInvoiceItemDto(
                i.Id,
                i.ProductId,
                i.ProductNameSnapshot,
                i.Quantity,
                i.ActualPurchasePricePerUnit,
                i.LineTotal)).ToList());
    }
}
