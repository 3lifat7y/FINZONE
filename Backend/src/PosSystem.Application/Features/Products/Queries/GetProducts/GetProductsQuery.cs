using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Products.DTOs;

namespace PosSystem.Application.Features.Products.Queries.GetProducts;

public record GetProductsQuery(
    string? SearchTerm = null,
    int? CategoryId = null,
    int? SupplierId = null) : IRequest<IReadOnlyList<ProductDto>>;

public class GetProductsQueryHandler : IRequestHandler<GetProductsQuery, IReadOnlyList<ProductDto>>
{
    private readonly IApplicationDbContext _context;

    public GetProductsQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<IReadOnlyList<ProductDto>> Handle(GetProductsQuery request, CancellationToken cancellationToken)
    {
        var query = _context.Products
            .AsNoTracking()
            .Include(p => p.Category)
            .Include(p => p.Supplier)
            .Include(p => p.Barcode)
            .AsQueryable();

        if (request.CategoryId.HasValue)
        {
            query = query.Where(p => p.CategoryId == request.CategoryId.Value);
        }

        if (request.SupplierId.HasValue)
        {
            query = query.Where(p => p.SupplierId == request.SupplierId.Value);
        }

        if (!string.IsNullOrWhiteSpace(request.SearchTerm))
        {
            var search = request.SearchTerm.Trim().ToLower();
            query = query.Where(p => p.Name.ToLower().Contains(search) ||
                                     (p.Barcode != null && p.Barcode.BarcodeNumber.Contains(search)));
        }

        return await query
            .OrderBy(p => p.Name)
            .Select(p => new ProductDto(
                p.Id,
                p.Name,
                p.CategoryId,
                p.Category != null ? p.Category.Name : null,
                p.SupplierId,
                p.Supplier != null ? p.Supplier.Name : null,
                p.DefaultPurchasePrice,
                p.SellingPrice,
                p.Barcode != null ? p.Barcode.BarcodeNumber : null,
                p.CreatedAtUtc,
                p.LastModifiedAtUtc,
                p.Barcode != null ? p.Barcode.BarcodeFormat : null,
                p.Barcode != null ? p.Barcode.Source : null))
            .ToListAsync(cancellationToken);
    }
}
