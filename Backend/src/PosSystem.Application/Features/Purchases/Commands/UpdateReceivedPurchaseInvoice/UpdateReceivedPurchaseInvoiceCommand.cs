using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Purchases.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Purchases.Commands.UpdateReceivedPurchaseInvoice;

public record UpdateReceivedPurchaseInvoiceCommand(
    int Id,
    int SupplierId,
    DateTime InvoiceDate,
    List<PurchaseItemInputDto> Items) : IRequest<PurchaseInvoiceDto>;

public class UpdateReceivedPurchaseInvoiceCommandValidator : AbstractValidator<UpdateReceivedPurchaseInvoiceCommand>
{
    public UpdateReceivedPurchaseInvoiceCommandValidator()
    {
        RuleFor(x => x.Id).GreaterThan(0).WithMessage("Valid purchase invoice ID is required.");
        RuleFor(x => x.SupplierId).GreaterThan(0).WithMessage("Valid supplier ID is required.");
        RuleFor(x => x.Items).NotEmpty().WithMessage("At least one purchase item is required.");

        RuleForEach(x => x.Items).ChildRules(item =>
        {
            item.RuleFor(i => i.ProductId).GreaterThan(0).WithMessage("Valid product ID is required.");
            item.RuleFor(i => i.Quantity).GreaterThan(0).WithMessage("Quantity must be greater than zero.");
            item.RuleFor(i => i.ActualPurchasePricePerUnit).GreaterThanOrEqualTo(0).WithMessage("Purchase price cannot be negative.");
        });
    }
}

public class UpdateReceivedPurchaseInvoiceCommandHandler : IRequestHandler<UpdateReceivedPurchaseInvoiceCommand, PurchaseInvoiceDto>
{
    private readonly IApplicationDbContext _context;

    public UpdateReceivedPurchaseInvoiceCommandHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<PurchaseInvoiceDto> Handle(UpdateReceivedPurchaseInvoiceCommand request, CancellationToken cancellationToken)
    {
        var invoice = await _context.PurchaseInvoices
            .Include(p => p.Supplier)
            .Include(p => p.Items)
            .FirstOrDefaultAsync(p => p.Id == request.Id, cancellationToken);

        if (invoice == null)
        {
            throw new EntityNotFoundException(nameof(PurchaseInvoice), request.Id);
        }

        if (invoice.Status == PurchaseInvoiceStatus.Cancelled)
        {
            throw new BusinessRuleValidationException(
                "CANCELLED_INVOICE_NOT_EDITABLE",
                "Cancelled purchase invoices cannot be edited.");
        }

        var supplier = await _context.Suppliers
            .FirstOrDefaultAsync(s => s.Id == request.SupplierId, cancellationToken);
        if (supplier == null)
        {
            throw new EntityNotFoundException(nameof(Supplier), request.SupplierId);
        }

        var allProductIds = invoice.Items.Select(i => i.ProductId)
            .Union(request.Items.Select(i => i.ProductId))
            .Distinct()
            .ToList();

        var products = await _context.Products
            .Where(p => allProductIds.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id, cancellationToken);

        foreach (var id in request.Items.Select(i => i.ProductId))
        {
            if (!products.ContainsKey(id))
            {
                throw new EntityNotFoundException(nameof(Product), id);
            }
        }

        var now = DateTime.UtcNow;

        // If Received, calculate and apply inventory deltas with negative stock protection (Decision 06)
        if (invoice.Status == PurchaseInvoiceStatus.Received)
        {
            var inventoryMap = await _context.InventoryItems
                .Where(i => allProductIds.Contains(i.ProductId))
                .ToDictionaryAsync(i => i.ProductId, cancellationToken);

            var oldQuantities = invoice.Items.GroupBy(i => i.ProductId).ToDictionary(g => g.Key, g => g.Sum(i => i.Quantity));
            var newQuantities = request.Items.GroupBy(i => i.ProductId).ToDictionary(g => g.Key, g => g.Sum(i => i.Quantity));

            // Verify non-negative stock constraint
            foreach (var productId in allProductIds)
            {
                var oldQty = oldQuantities.GetValueOrDefault(productId, 0);
                var newQty = newQuantities.GetValueOrDefault(productId, 0);
                var delta = newQty - oldQty;

                if (delta < 0)
                {
                    var reduction = -delta;
                    var currentStock = inventoryMap.TryGetValue(productId, out var inv) ? inv.AvailableQuantity : 0;
                    if (currentStock < reduction)
                    {
                        var prodName = products[productId].Name;
                        throw new BusinessRuleValidationException(
                            "NEGATIVE_STOCK_PREVENTED",
                            $"Stock cannot be reduced: modifying '{prodName}' reduces stock by {reduction}, but only {currentStock} units are available.");
                    }
                }
            }

            // Apply stock deltas
            foreach (var productId in allProductIds)
            {
                var oldQty = oldQuantities.GetValueOrDefault(productId, 0);
                var newQty = newQuantities.GetValueOrDefault(productId, 0);
                var delta = newQty - oldQty;

                if (delta > 0)
                {
                    if (inventoryMap.TryGetValue(productId, out var inv))
                    {
                        inv.Increment(delta, now);
                    }
                    else
                    {
                        inv = new InventoryItem(productId, delta, now);
                        _context.InventoryItems.Add(inv);
                    }
                }
                else if (delta < 0)
                {
                    var inv = inventoryMap[productId];
                    inv.Decrement(-delta, now);
                }
            }
        }

        // Update invoice header and replace line items
        invoice.UpdateHeader(request.SupplierId, request.InvoiceDate);
        invoice.ClearItems();

        foreach (var item in request.Items)
        {
            var product = products[item.ProductId];
            invoice.AddItem(item.ProductId, product.Name, item.Quantity, item.ActualPurchasePricePerUnit);
        }

        await _context.SaveChangesAsync(cancellationToken);

        return new PurchaseInvoiceDto(
            invoice.Id,
            invoice.InvoiceNumber,
            invoice.SupplierId,
            supplier.Name,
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
