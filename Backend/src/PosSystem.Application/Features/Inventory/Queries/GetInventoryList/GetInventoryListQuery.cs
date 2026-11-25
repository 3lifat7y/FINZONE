using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Inventory.DTOs;

namespace PosSystem.Application.Features.Inventory.Queries.GetInventoryList;

public record GetInventoryListQuery(
    string? Barcode = null,
    string? ProductName = null,
    int? CategoryId = null,
    int? SupplierId = null) : IRequest<IReadOnlyList<InventoryItemDto>>;

public class GetInventoryListQueryHandler : IRequestHandler<GetInventoryListQuery, IReadOnlyList<InventoryItemDto>>
{
    private readonly IApplicationDbContext _context;

    public GetInventoryListQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<IReadOnlyList<InventoryItemDto>> Handle(GetInventoryListQuery request, CancellationToken cancellationToken)
    {
        // Decision 11: Products without confirmed purchase receiving have no inventory records
        // and are excluded from stock listings until received.
        // Direct projection via .Select() avoids redundant eager loading joins.
        var query = _context.InventoryItems
            .AsNoTracking()
            .Where(i => i.Product != null && !i.Product.IsDeleted && !i.Product.IsService)
            .AsQueryable();

        if (request.CategoryId.HasValue)
        {
            query = query.Where(i => i.Product!.CategoryId == request.CategoryId.Value);
        }

        if (request.SupplierId.HasValue)
        {
            query = query.Where(i => i.Product!.SupplierId == request.SupplierId.Value);
        }

        if (!string.IsNullOrWhiteSpace(request.ProductName))
        {
            var search = request.ProductName.Trim().ToLower();
            query = query.Where(i => i.Product!.Name.ToLower().Contains(search));
        }

        if (!string.IsNullOrWhiteSpace(request.Barcode))
        {
            var barcode = request.Barcode.Trim();
            query = query.Where(i => i.Product!.Barcode != null && i.Product.Barcode.BarcodeNumber == barcode);
        }

        var rows = await query
            .OrderBy(i => i.Product!.Name)
            .Select(i => new
            {
                i.Id,
                i.ProductId,
                ProductName = i.Product!.Name,
                BarcodeNumber = i.Product.Barcode != null ? i.Product.Barcode.BarcodeNumber : null,
                i.Product.CategoryId,
                CategoryName = i.Product.Category != null ? i.Product.Category.Name : null,
                i.Product.SupplierId,
                SupplierName = i.Product.Supplier != null ? i.Product.Supplier.Name : null,
                SellingPrice = i.ProductVariant != null && i.ProductVariant.PriceOverride.HasValue
                    ? i.ProductVariant.PriceOverride.Value
                    : i.Product.SellingPrice,
                i.AvailableQuantity,
                i.LastUpdatedUtc,
                i.ProductVariantId,
                VariantSku = i.ProductVariant != null ? i.ProductVariant.VariantSku : null,
                VariantSize = i.ProductVariant != null ? i.ProductVariant.Size : null,
                VariantColor = i.ProductVariant != null ? i.ProductVariant.Color : null,
                VariantColorHex = i.ProductVariant != null ? i.ProductVariant.ColorHex : null,
                i.Product.IsService
            })
            .ToListAsync(cancellationToken);

        var productIds = rows.Select(r => r.ProductId).Distinct().ToList();
        var batchStats = productIds.Any()
            ? (await _context.InventoryBatches
                .AsNoTracking()
                .Where(b => productIds.Contains(b.ProductId) && b.RemainingQuantity > 0)
                .ToListAsync(cancellationToken))
                .GroupBy(b => b.ProductId)
                .ToDictionary(g => g.Key, g => new BatchStatInfo(
                    g.Count(),
                    g.Where(b => b.ExpiryDate.HasValue).Select(b => b.ExpiryDate).DefaultIfEmpty(null).Min()))
            : new Dictionary<int, BatchStatInfo>();

        var serialCounts = productIds.Any()
            ? await _context.InventorySerialUnits
                .AsNoTracking()
                .Where(s => productIds.Contains(s.ProductId) && s.Status == PosSystem.Domain.Constants.SerialUnitStatus.InStock)
                .GroupBy(s => s.ProductId)
                .Select(g => new { ProductId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.ProductId, x => x.Count, cancellationToken)
            : new Dictionary<int, int>();

        return rows.Select(r =>
        {
            batchStats.TryGetValue(r.ProductId, out var bStat);
            serialCounts.TryGetValue(r.ProductId, out var sCount);
            return new InventoryItemDto(
                r.Id,
                r.ProductId,
                r.ProductName,
                r.BarcodeNumber,
                r.CategoryId,
                r.CategoryName,
                r.SupplierId,
                r.SupplierName,
                r.SellingPrice,
                r.AvailableQuantity,
                r.LastUpdatedUtc,
                r.ProductVariantId,
                r.VariantSku,
                r.VariantSize,
                r.VariantColor,
                r.VariantColorHex,
                bStat?.NearestExpiry,
                bStat?.Count ?? 0,
                sCount,
                r.IsService);
        }).ToList();
    }

    private sealed record BatchStatInfo(int Count, DateTime? NearestExpiry);
}
