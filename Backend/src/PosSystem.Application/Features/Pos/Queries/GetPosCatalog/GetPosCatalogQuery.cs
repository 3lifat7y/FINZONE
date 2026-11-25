using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Industry.Restaurant;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Products.Common;
using PosSystem.Domain.Constants;

namespace PosSystem.Application.Features.Pos.Queries.GetPosCatalog;

public record PosCatalogCategoryDto(
    int Id,
    string Name);

public record PosCatalogItemDto(
    int Id,
    string Name,
    int? CategoryId,
    string? CategoryName,
    decimal SellingPrice,
    decimal DefaultPurchasePrice,
    string? BarcodeNumber,
    string? BarcodeFormat,
    decimal AvailableStock,
    bool IsStockExempt,
    string ProductKind,
    bool AllowOpenPrice,
    string? AttributesJson);

public record PosCatalogDto(
    string IndustryCode,
    IReadOnlyList<PosCatalogCategoryDto> Categories,
    IReadOnlyList<PosCatalogItemDto> Products,
    IReadOnlyList<SalesInvoiceDraftSummaryDto> ActiveDrafts,
    IReadOnlyList<RestaurantModifierGroupDto>? ModifierGroups = null);

public record GetPosCatalogQuery : IRequest<PosCatalogDto>;

public class GetPosCatalogQueryHandler : IRequestHandler<GetPosCatalogQuery, PosCatalogDto>
{
    private readonly IApplicationDbContext _context;

    public GetPosCatalogQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<PosCatalogDto> Handle(GetPosCatalogQuery request, CancellationToken cancellationToken)
    {
        var rawIndustryCode = await _context.TenantIndustryProfiles
            .AsNoTracking()
            .OrderByDescending(p => p.UpdatedAtUtc)
            .Select(p => p.IndustryCode)
            .FirstOrDefaultAsync(cancellationToken);

        var industryCode = ProductAttributesSchema.NormalizeIndustryCode(rawIndustryCode);

        var categories = await _context.Categories
            .AsNoTracking()
            .OrderBy(c => c.Name)
            .Select(c => new PosCatalogCategoryDto(c.Id, c.Name))
            .ToListAsync(cancellationToken);

        var rawProducts = await _context.Products
            .AsNoTracking()
            .OrderBy(p => p.Name)
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.CategoryId,
                CategoryName = p.Category != null ? p.Category.Name : null,
                p.SellingPrice,
                p.DefaultPurchasePrice,
                BarcodeNumber = p.Barcode != null ? p.Barcode.BarcodeNumber : null,
                BarcodeFormat = p.Barcode != null ? p.Barcode.BarcodeFormat : null,
                AvailableStock = p.InventoryItems.Any() ? p.InventoryItems.Sum(i => i.AvailableQuantity) : 0m,
                p.AttributesJson
            })
            .ToListAsync(cancellationToken);

        var products = rawProducts
            .Select(p => new PosCatalogItemDto(
                p.Id,
                p.Name,
                p.CategoryId,
                p.CategoryName,
                p.SellingPrice,
                p.DefaultPurchasePrice,
                p.BarcodeNumber,
                p.BarcodeFormat,
                p.AvailableStock,
                ProductAttributesSchema.IsStockExempt(p.AttributesJson),
                ProductAttributesSchema.ExtractProductKind(p.AttributesJson),
                ProductAttributesSchema.ExtractAllowOpenPrice(p.AttributesJson),
                p.AttributesJson))
            .ToList();

        var activeDrafts = await _context.SalesInvoices
            .AsNoTracking()
            .Where(i => i.Status == SalesInvoiceStatus.Draft)
            .OrderByDescending(i => i.CreatedAtUtc)
            .Select(i => new SalesInvoiceDraftSummaryDto(
                i.Id,
                i.InvoiceNumber,
                i.CustomerId,
                i.Customer != null ? i.Customer.Name : null,
                i.TotalAmount,
                i.Items.Count,
                i.CreatedAtUtc,
                i.OrderType))
            .ToListAsync(cancellationToken);

        IReadOnlyList<RestaurantModifierGroupDto>? modifierGroups = null;
        if (industryCode == "RESTAURANT_CAFE")
        {
            modifierGroups = await new GetRestaurantModifierGroupsQueryHandler(_context)
                .Handle(new GetRestaurantModifierGroupsQuery(ActiveOnly: true), cancellationToken);
        }

        return new PosCatalogDto(industryCode, categories, products, activeDrafts, modifierGroups);
    }
}
