using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.DTOs;

namespace PosSystem.Application.Features.Dashboard.Queries.GetLowStockAlerts;

/// <summary>
/// Query to retrieve physical inventory items with available quantity at or below a given threshold (DEC-07-04).
/// Backed by indexed InventoryItems table and tenant isolation, ordered by available stock ascending.
/// </summary>
public record GetLowStockAlertsQuery(int Threshold = 5) : IRequest<IReadOnlyList<LowStockAlertItemDto>>;

public class GetLowStockAlertsQueryHandler : IRequestHandler<GetLowStockAlertsQuery, IReadOnlyList<LowStockAlertItemDto>>
{
    private readonly IApplicationDbContext _context;

    public GetLowStockAlertsQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<IReadOnlyList<LowStockAlertItemDto>> Handle(GetLowStockAlertsQuery request, CancellationToken cancellationToken)
    {
        var threshold = request.Threshold < 0 ? 0 : request.Threshold;

        var items = await _context.InventoryItems
            .AsNoTracking()
            .Where(i => i.AvailableQuantity <= threshold && !i.Product!.IsDeleted && !i.Product!.IsService)
            .OrderBy(i => i.AvailableQuantity)
            .Select(i => new LowStockAlertItemDto(
                i.ProductId,
                i.ProductVariant != null
                    ? $"{i.Product!.Name} ({i.ProductVariant.Size} / {i.ProductVariant.Color})"
                    : i.Product!.Name,
                i.AvailableQuantity,
                i.Product.Category != null ? i.Product.Category.Name : null,
                i.Product.Supplier != null ? i.Product.Supplier.Name : null,
                i.ProductVariant != null && i.ProductVariant.PriceOverride.HasValue
                    ? i.ProductVariant.PriceOverride.Value
                    : i.Product.SellingPrice))
            .ToListAsync(cancellationToken);

        return items;
    }
}
