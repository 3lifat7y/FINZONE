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
    List<PurchaseItemInputDto> Items,
    string? InvoiceNumber = null) : IRequest<PurchaseInvoiceDto>;

public class UpdateReceivedPurchaseInvoiceCommandValidator : AbstractValidator<UpdateReceivedPurchaseInvoiceCommand>
{
    public UpdateReceivedPurchaseInvoiceCommandValidator()
    {
        RuleFor(x => x.Id).GreaterThan(0).WithMessage("Valid purchase invoice ID is required.");
        RuleFor(x => x.SupplierId).GreaterThan(0).WithMessage("Valid supplier ID is required.");
        RuleFor(x => x.Items).NotEmpty().WithMessage("At least one purchase item is required.");

        When(x => !string.IsNullOrWhiteSpace(x.InvoiceNumber), () =>
        {
            RuleFor(x => x.InvoiceNumber!)
                .MinimumLength(2).WithMessage("Invoice number must be at least 2 characters.")
                .MaximumLength(100).WithMessage("Invoice number cannot exceed 100 characters.");
        });

        RuleForEach(x => x.Items).ChildRules(item =>
        {
            item.RuleFor(i => i.ProductId).GreaterThan(0).WithMessage("Valid product ID is required.");
            item.RuleFor(i => i.Quantity).GreaterThan(0m).WithMessage("Quantity must be greater than zero.");
            item.RuleFor(i => i.ActualPurchasePricePerUnit).GreaterThanOrEqualTo(0).WithMessage("Purchase price cannot be negative.");
        });
    }
}

public class UpdateReceivedPurchaseInvoiceCommandHandler : IRequestHandler<UpdateReceivedPurchaseInvoiceCommand, PurchaseInvoiceDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;

    public UpdateReceivedPurchaseInvoiceCommandHandler(
        IApplicationDbContext context,
        ICurrentUserService currentUserService)
    {
        _context = context;
        _currentUserService = currentUserService;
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

        // Modifying Received invoices is strictly restricted to TenantOwner or Admin role (Decision 09)
        if (invoice.Status == PurchaseInvoiceStatus.Received &&
            _currentUserService.Role != StoreRoles.TenantOwner &&
            _currentUserService.Role != Roles.Admin)
        {
            throw new BusinessRuleValidationException(
                "ADMIN_ROLE_REQUIRED",
                "Only store owners or administrators are authorized to modify received purchase invoices.");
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
            .Include(p => p.Barcode)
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

        // If Received, calculate and apply inventory deltas keyed by (ProductId, ProductVariantId) with negative stock protection (Decision 06)
        if (invoice.Status == PurchaseInvoiceStatus.Received)
        {
            var inventoryList = await _context.InventoryItems
                .Where(i => allProductIds.Contains(i.ProductId))
                .ToListAsync(cancellationToken);

            var oldQuantities = invoice.Items
                .GroupBy(i => (i.ProductId, i.ProductVariantId))
                .ToDictionary(g => g.Key, g => g.Sum(i => i.Quantity));
            var newQuantities = request.Items
                .GroupBy(i => (i.ProductId, i.ProductVariantId))
                .ToDictionary(g => g.Key, g => g.Sum(i => i.Quantity));

            var allKeys = oldQuantities.Keys.Union(newQuantities.Keys).Distinct().ToList();

            // Verify non-negative stock constraint
            foreach (var key in allKeys)
            {
                var oldQty = oldQuantities.GetValueOrDefault(key, 0);
                var newQty = newQuantities.GetValueOrDefault(key, 0);
                var delta = newQty - oldQty;

                if (delta < 0)
                {
                    var reduction = -delta;
                    var inv = inventoryList.FirstOrDefault(i => i.ProductId == key.ProductId && i.ProductVariantId == key.ProductVariantId);
                    var currentStock = inv?.AvailableQuantity ?? 0;
                    if (currentStock < reduction)
                    {
                        var prodName = products[key.ProductId].Name;
                        throw new BusinessRuleValidationException(
                            "NEGATIVE_STOCK_PREVENTED",
                            $"Stock cannot be reduced: modifying '{prodName}' reduces stock by {reduction}, but only {currentStock} units are available.");
                    }
                }
            }

            // Apply stock deltas
            foreach (var key in allKeys)
            {
                var oldQty = oldQuantities.GetValueOrDefault(key, 0);
                var newQty = newQuantities.GetValueOrDefault(key, 0);
                var delta = newQty - oldQty;

                if (delta > 0)
                {
                    var inv = inventoryList.FirstOrDefault(i => i.ProductId == key.ProductId && i.ProductVariantId == key.ProductVariantId);
                    if (inv != null)
                    {
                        inv.Increment(delta, now);
                    }
                    else
                    {
                        inv = new InventoryItem(key.ProductId, delta, now, key.ProductVariantId);
                        _context.InventoryItems.Add(inv);
                        inventoryList.Add(inv);
                    }
                }
                else if (delta < 0)
                {
                    var inv = inventoryList.First(i => i.ProductId == key.ProductId && i.ProductVariantId == key.ProductVariantId);
                    inv.Decrement(-delta, now);
                }
            }
        }

        // Update invoice header and replace line items
        if (invoice.Status == PurchaseInvoiceStatus.Draft && !string.IsNullOrWhiteSpace(request.InvoiceNumber))
        {
            var trimmedInvoiceNumber = request.InvoiceNumber.Trim();
            if (!string.Equals(trimmedInvoiceNumber, invoice.InvoiceNumber, StringComparison.OrdinalIgnoreCase))
            {
                var exists = await _context.PurchaseInvoices
                    .AnyAsync(p => p.Id != request.Id && p.InvoiceNumber.ToLower() == trimmedInvoiceNumber.ToLower(), cancellationToken);

                if (exists)
                {
                    throw new BusinessRuleValidationException(
                        "INVOICE_NUMBER_ALREADY_EXISTS",
                        $"Purchase invoice number '{trimmedInvoiceNumber}' already exists in the system.");
                }

                invoice.UpdateDraft(trimmedInvoiceNumber, request.SupplierId, request.InvoiceDate);
            }
            else
            {
                invoice.UpdateHeader(request.SupplierId, request.InvoiceDate);
            }
        }
        else
        {
            invoice.UpdateHeader(request.SupplierId, request.InvoiceDate);
        }

        invoice.ClearItems();

        foreach (var item in request.Items)
        {
            var product = products[item.ProductId];
            invoice.AddItem(
                item.ProductId,
                product.Name,
                item.Quantity,
                item.ActualPurchasePricePerUnit,
                item.ProductVariantId,
                item.BatchNumber,
                item.ExpiryDate,
                PurchaseItemMapper.SerializeSerials(item.SerialNumbers));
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
            invoice.Items.Select(i => PurchaseItemMapper.ToDto(
                i,
                products.TryGetValue(i.ProductId, out var prod) ? prod.Barcode?.BarcodeNumber : null)).ToList());
    }
}
