using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Inventory.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Inventory.Queries.GetStockByProductId;

public record GetStockByProductIdQuery(int ProductId) : IRequest<ProductStockDto>;

public class GetStockByProductIdQueryHandler : IRequestHandler<GetStockByProductIdQuery, ProductStockDto>
{
    private readonly IApplicationDbContext _context;

    public GetStockByProductIdQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<ProductStockDto> Handle(GetStockByProductIdQuery request, CancellationToken cancellationToken)
    {
        var product = await _context.Products
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == request.ProductId, cancellationToken);

        if (product == null)
        {
            throw new EntityNotFoundException(nameof(Product), request.ProductId);
        }

        // Decision 11: If product has not yet been received in a confirmed purchase,
        // no inventory item exists, returning 404 per API specification.
        var inventoryItems = await _context.InventoryItems
            .AsNoTracking()
            .Include(i => i.ProductVariant)
            .Where(i => i.ProductId == request.ProductId)
            .ToListAsync(cancellationToken);

        if (!inventoryItems.Any())
        {
            throw new EntityNotFoundException(nameof(InventoryItem), request.ProductId);
        }

        var today = DateTime.UtcNow.Date;
        var batches = await _context.InventoryBatches
            .AsNoTracking()
            .Where(b => b.ProductId == request.ProductId && b.RemainingQuantity > 0)
            .OrderBy(b => b.ExpiryDate ?? DateTime.MaxValue)
            .Select(b => new InventoryBatchDto(
                b.Id,
                b.ProductId,
                product.Name,
                b.BatchNumber,
                b.ExpiryDate,
                b.InitialQuantity,
                b.RemainingQuantity,
                b.PurchaseInvoiceId,
                b.ReceivedAtUtc,
                b.ExpiryDate.HasValue ? (int?)(b.ExpiryDate.Value.Date - today).TotalDays : null,
                b.ExpiryDate.HasValue && b.ExpiryDate.Value.Date <= today))
            .ToListAsync(cancellationToken);

        var serials = await _context.InventorySerialUnits
            .AsNoTracking()
            .Include(s => s.Customer)
            .Where(s => s.ProductId == request.ProductId)
            .OrderByDescending(s => s.CreatedAtUtc)
            .Select(s => new InventorySerialUnitDto(
                s.Id,
                s.ProductId,
                product.Name,
                s.SerialNumber,
                s.Imei,
                s.Status,
                s.PurchaseInvoiceId,
                s.SalesInvoiceId,
                s.CustomerId,
                s.Customer != null ? s.Customer.Name : null,
                s.WarrantyStartUtc,
                s.WarrantyExpiryUtc,
                s.Notes))
            .ToListAsync(cancellationToken);

        var variantStocks = inventoryItems
            .Where(i => i.ProductVariantId.HasValue)
            .Select(i => new InventoryItemDto(
                i.Id,
                i.ProductId,
                product.Name,
                null,
                product.CategoryId,
                null,
                product.SupplierId,
                null,
                i.ProductVariant?.PriceOverride ?? product.SellingPrice,
                i.AvailableQuantity,
                i.LastUpdatedUtc,
                i.ProductVariantId,
                i.ProductVariant?.VariantSku,
                i.ProductVariant?.Size,
                i.ProductVariant?.Color,
                i.ProductVariant?.ColorHex))
            .ToList();

        return new ProductStockDto(
            product.Id,
            product.Name,
            inventoryItems.Sum(i => i.AvailableQuantity),
            inventoryItems.Max(i => i.LastUpdatedUtc),
            batches,
            serials,
            variantStocks);
    }
}
