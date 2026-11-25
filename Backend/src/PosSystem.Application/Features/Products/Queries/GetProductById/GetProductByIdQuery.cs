using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Products.Common;
using PosSystem.Application.Features.Products.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Products.Queries.GetProductById;

public record GetProductByIdQuery(int Id) : IRequest<ProductDto>;

public class GetProductByIdQueryHandler : IRequestHandler<GetProductByIdQuery, ProductDto>
{
    private readonly IApplicationDbContext _context;

    public GetProductByIdQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<ProductDto> Handle(GetProductByIdQuery request, CancellationToken cancellationToken)
    {
        var product = await _context.Products
            .AsNoTracking()
            .Include(p => p.Category)
            .Include(p => p.Supplier)
            .Include(p => p.Barcode)
            .FirstOrDefaultAsync(p => p.Id == request.Id, cancellationToken);

        if (product == null)
        {
            throw new EntityNotFoundException(nameof(Product), request.Id);
        }

        return new ProductDto(
            product.Id,
            product.Name,
            product.CategoryId,
            product.Category != null ? product.Category.Name : null,
            product.SupplierId,
            product.Supplier != null ? product.Supplier.Name : null,
            product.DefaultPurchasePrice,
            product.SellingPrice,
            product.Barcode?.BarcodeNumber,
            product.CreatedAtUtc,
            product.LastModifiedAtUtc,
            product.Barcode?.BarcodeFormat,
            product.Barcode?.Source,
            product.AttributesJson,
            ProductAttributesSchema.ExtractProductKind(product.AttributesJson),
            ProductAttributesSchema.ExtractAllowOpenPrice(product.AttributesJson));
    }
}
