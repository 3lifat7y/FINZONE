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
        var query = _context.InventoryItems
            .AsNoTracking()
            .Include(i => i.Product)
                .ThenInclude(p => p!.Category)
            .Include(i => i.Product)
                .ThenInclude(p => p!.Supplier)
            .Include(i => i.Product)
                .ThenInclude(p => p!.Barcode)
            .Where(i => i.Product != null && !i.Product.IsDeleted)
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

        return await query
            .OrderBy(i => i.Product!.Name)
            .Select(i => new InventoryItemDto(
                i.Id,
                i.ProductId,
                i.Product!.Name,
                i.Product.Barcode != null ? i.Product.Barcode.BarcodeNumber : null,
                i.Product.CategoryId,
                i.Product.Category != null ? i.Product.Category.Name : null,
                i.Product.SupplierId,
                i.Product.Supplier != null ? i.Product.Supplier.Name : null,
                i.Product.SellingPrice,
                i.AvailableQuantity,
                i.LastUpdatedUtc))
            .ToListAsync(cancellationToken);
    }
}
