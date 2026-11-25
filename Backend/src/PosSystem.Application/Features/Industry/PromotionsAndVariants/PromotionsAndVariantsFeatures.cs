using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Industry.PromotionsAndVariants;

public record PromotionRuleDto(
    int Id,
    string Name,
    int? ProductId,
    string? ProductName,
    int? CategoryId,
    string? CategoryName,
    string RuleType,
    decimal RequiredQuantity,
    decimal PromoPrice,
    decimal DiscountPercentage,
    DateTime? StartsAtUtc,
    DateTime? EndsAtUtc,
    bool IsActive);

public record GetPromotionRulesQuery(bool ActiveOnly = false) : IRequest<IReadOnlyList<PromotionRuleDto>>;

public class GetPromotionRulesQueryHandler : IRequestHandler<GetPromotionRulesQuery, IReadOnlyList<PromotionRuleDto>>
{
    private readonly IApplicationDbContext _context;

    public GetPromotionRulesQueryHandler(IApplicationDbContext context) => _context = context;

    public async Task<IReadOnlyList<PromotionRuleDto>> Handle(GetPromotionRulesQuery request, CancellationToken cancellationToken)
    {
        var query = _context.PromotionRules
            .AsNoTracking()
            .Include(r => r.Product)
            .Include(r => r.Category)
            .AsQueryable();

        if (request.ActiveOnly)
        {
            query = query.Where(r => r.IsActive);
        }

        return await query
            .OrderByDescending(r => r.IsActive)
            .ThenBy(r => r.Name)
            .Select(r => new PromotionRuleDto(
                r.Id,
                r.Name,
                r.ProductId,
                r.Product != null ? r.Product.Name : null,
                r.CategoryId,
                r.Category != null ? r.Category.Name : null,
                r.RuleType,
                r.RequiredQuantity,
                r.PromoPrice,
                r.DiscountPercentage,
                r.StartsAtUtc,
                r.EndsAtUtc,
                r.IsActive))
            .ToListAsync(cancellationToken);
    }
}

public record CreatePromotionRuleCommand(
    string Name,
    int? ProductId,
    int? CategoryId,
    string RuleType,
    decimal RequiredQuantity,
    decimal PromoPrice,
    decimal DiscountPercentage,
    DateTime? StartsAtUtc = null,
    DateTime? EndsAtUtc = null) : IRequest<PromotionRuleDto>;

public class CreatePromotionRuleCommandHandler : IRequestHandler<CreatePromotionRuleCommand, PromotionRuleDto>
{
    private readonly IApplicationDbContext _context;

    public CreatePromotionRuleCommandHandler(IApplicationDbContext context) => _context = context;

    public async Task<PromotionRuleDto> Handle(CreatePromotionRuleCommand request, CancellationToken cancellationToken)
    {
        var rule = new PromotionRule(
            request.Name,
            request.ProductId,
            request.CategoryId,
            request.RuleType,
            request.RequiredQuantity,
            request.PromoPrice,
            request.DiscountPercentage,
            request.StartsAtUtc,
            request.EndsAtUtc,
            isActive: true);

        _context.PromotionRules.Add(rule);
        await _context.SaveChangesAsync(cancellationToken);

        string? productName = null;
        if (rule.ProductId.HasValue)
        {
            productName = await _context.Products
                .AsNoTracking()
                .Where(p => p.Id == rule.ProductId.Value)
                .Select(p => p.Name)
                .FirstOrDefaultAsync(cancellationToken);
        }

        string? categoryName = null;
        if (rule.CategoryId.HasValue)
        {
            categoryName = await _context.Categories
                .AsNoTracking()
                .Where(c => c.Id == rule.CategoryId.Value)
                .Select(c => c.Name)
                .FirstOrDefaultAsync(cancellationToken);
        }

        return new PromotionRuleDto(
            rule.Id,
            rule.Name,
            rule.ProductId,
            productName,
            rule.CategoryId,
            categoryName,
            rule.RuleType,
            rule.RequiredQuantity,
            rule.PromoPrice,
            rule.DiscountPercentage,
            rule.StartsAtUtc,
            rule.EndsAtUtc,
            rule.IsActive);
    }
}

public record TogglePromotionRuleCommand(int Id, bool IsActive) : IRequest<PromotionRuleDto>;

public class TogglePromotionRuleCommandHandler : IRequestHandler<TogglePromotionRuleCommand, PromotionRuleDto>
{
    private readonly IApplicationDbContext _context;

    public TogglePromotionRuleCommandHandler(IApplicationDbContext context) => _context = context;

    public async Task<PromotionRuleDto> Handle(TogglePromotionRuleCommand request, CancellationToken cancellationToken)
    {
        var rule = await _context.PromotionRules
            .Include(r => r.Product)
            .Include(r => r.Category)
            .FirstOrDefaultAsync(r => r.Id == request.Id, cancellationToken)
            ?? throw new EntityNotFoundException(nameof(PromotionRule), request.Id);

        rule.SetActive(request.IsActive);
        await _context.SaveChangesAsync(cancellationToken);

        return new PromotionRuleDto(
            rule.Id,
            rule.Name,
            rule.ProductId,
            rule.Product?.Name,
            rule.CategoryId,
            rule.Category?.Name,
            rule.RuleType,
            rule.RequiredQuantity,
            rule.PromoPrice,
            rule.DiscountPercentage,
            rule.StartsAtUtc,
            rule.EndsAtUtc,
            rule.IsActive);
    }
}

public record DeletePromotionRuleCommand(int Id) : IRequest;

public class DeletePromotionRuleCommandHandler : IRequestHandler<DeletePromotionRuleCommand>
{
    private readonly IApplicationDbContext _context;

    public DeletePromotionRuleCommandHandler(IApplicationDbContext context) => _context = context;

    public async Task Handle(DeletePromotionRuleCommand request, CancellationToken cancellationToken)
    {
        var rule = await _context.PromotionRules.FirstOrDefaultAsync(r => r.Id == request.Id, cancellationToken)
            ?? throw new EntityNotFoundException(nameof(PromotionRule), request.Id);

        rule.IsDeleted = true;
        rule.DeletedAtUtc = DateTime.UtcNow;
        await _context.SaveChangesAsync(cancellationToken);
    }
}

public record ProductVariantDto(
    int Id,
    int ProductId,
    string Size,
    string Color,
    string? ColorHex,
    string VariantSku,
    decimal? PriceOverride,
    bool IsActive,
    decimal AvailableQuantity);

public record ProductVariantInput(
    string Size,
    string Color,
    string VariantSku,
    string? ColorHex = null,
    decimal? PriceOverride = null,
    bool IsActive = true);

public record GetProductVariantsQuery(int ProductId) : IRequest<IReadOnlyList<ProductVariantDto>>;

public class GetProductVariantsQueryHandler : IRequestHandler<GetProductVariantsQuery, IReadOnlyList<ProductVariantDto>>
{
    private readonly IApplicationDbContext _context;

    public GetProductVariantsQueryHandler(IApplicationDbContext context) => _context = context;

    public async Task<IReadOnlyList<ProductVariantDto>> Handle(GetProductVariantsQuery request, CancellationToken cancellationToken)
    {
        var variants = await _context.ProductVariants
            .AsNoTracking()
            .Where(v => v.ProductId == request.ProductId)
            .OrderBy(v => v.Size)
            .ThenBy(v => v.Color)
            .ToListAsync(cancellationToken);

        var stockMap = await _context.InventoryItems
            .AsNoTracking()
            .Where(i => i.ProductId == request.ProductId && i.ProductVariantId.HasValue)
            .ToDictionaryAsync(i => i.ProductVariantId!.Value, i => i.AvailableQuantity, cancellationToken);

        return variants
            .Select(v => new ProductVariantDto(
                v.Id,
                v.ProductId,
                v.Size,
                v.Color,
                v.ColorHex,
                v.VariantSku,
                v.PriceOverride,
                v.IsActive,
                stockMap.GetValueOrDefault(v.Id, 0m)))
            .ToList();
    }
}

public record SaveProductVariantsCommand(int ProductId, List<ProductVariantInput> Variants) : IRequest<IReadOnlyList<ProductVariantDto>>;

public class SaveProductVariantsCommandHandler : IRequestHandler<SaveProductVariantsCommand, IReadOnlyList<ProductVariantDto>>
{
    private readonly IApplicationDbContext _context;

    public SaveProductVariantsCommandHandler(IApplicationDbContext context) => _context = context;

    public async Task<IReadOnlyList<ProductVariantDto>> Handle(SaveProductVariantsCommand request, CancellationToken cancellationToken)
    {
        var product = await _context.Products.FirstOrDefaultAsync(p => p.Id == request.ProductId, cancellationToken)
            ?? throw new EntityNotFoundException(nameof(Product), request.ProductId);

        var existing = await _context.ProductVariants
            .Where(v => v.ProductId == request.ProductId)
            .ToListAsync(cancellationToken);

        foreach (var input in request.Variants)
        {
            var matched = existing.FirstOrDefault(v =>
                string.Equals(v.Size, input.Size.Trim(), StringComparison.OrdinalIgnoreCase) &&
                string.Equals(v.Color, input.Color.Trim(), StringComparison.OrdinalIgnoreCase));

            if (matched != null)
            {
                matched.UpdateDetails(input.Size, input.Color, input.VariantSku, input.ColorHex, input.PriceOverride, null, input.IsActive);
            }
            else
            {
                var created = new ProductVariant(product.Id, input.Size, input.Color, input.VariantSku, input.ColorHex, input.PriceOverride, null, input.IsActive);
                _context.ProductVariants.Add(created);
            }
        }

        await _context.SaveChangesAsync(cancellationToken);
        return await new GetProductVariantsQueryHandler(_context).Handle(new GetProductVariantsQuery(product.Id), cancellationToken);
    }
}
