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
        var inventoryItem = await _context.InventoryItems
            .AsNoTracking()
            .FirstOrDefaultAsync(i => i.ProductId == request.ProductId, cancellationToken);

        if (inventoryItem == null)
        {
            throw new EntityNotFoundException(nameof(InventoryItem), request.ProductId);
        }

        return new ProductStockDto(
            product.Id,
            product.Name,
            inventoryItem.AvailableQuantity,
            inventoryItem.LastUpdatedUtc);
    }
}
