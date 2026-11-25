using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Industry.Restaurant;

public record RestaurantModifierOptionDto(
    int Id,
    string Name,
    decimal ExtraPrice,
    bool IsAvailable,
    int DisplayOrder);

public record RestaurantModifierGroupDto(
    int Id,
    string Name,
    string SelectionType,
    bool IsRequired,
    int DisplayOrder,
    bool IsActive,
    IReadOnlyList<RestaurantModifierOptionDto> Options);

public record ModifierOptionInput(
    string Name,
    decimal ExtraPrice,
    bool IsAvailable = true,
    int DisplayOrder = 0);

public record GetRestaurantModifierGroupsQuery(bool ActiveOnly = false) : IRequest<IReadOnlyList<RestaurantModifierGroupDto>>;

public class GetRestaurantModifierGroupsQueryHandler : IRequestHandler<GetRestaurantModifierGroupsQuery, IReadOnlyList<RestaurantModifierGroupDto>>
{
    private readonly IApplicationDbContext _context;

    public GetRestaurantModifierGroupsQueryHandler(IApplicationDbContext context) => _context = context;

    public async Task<IReadOnlyList<RestaurantModifierGroupDto>> Handle(
        GetRestaurantModifierGroupsQuery request,
        CancellationToken cancellationToken)
    {
        var query = _context.RestaurantModifierGroups
            .AsNoTracking()
            .Include(g => g.Options)
            .AsQueryable();

        if (request.ActiveOnly)
        {
            query = query.Where(g => g.IsActive);
        }

        var groups = await query
            .OrderBy(g => g.DisplayOrder)
            .ThenBy(g => g.Id)
            .ToListAsync(cancellationToken);

        return groups.Select(g => new RestaurantModifierGroupDto(
            g.Id,
            g.Name,
            g.SelectionType,
            g.IsRequired,
            g.DisplayOrder,
            g.IsActive,
            g.Options
                .Where(o => !request.ActiveOnly || o.IsAvailable)
                .OrderBy(o => o.DisplayOrder)
                .ThenBy(o => o.Id)
                .Select(o => new RestaurantModifierOptionDto(o.Id, o.Name, o.ExtraPrice, o.IsAvailable, o.DisplayOrder))
                .ToList()
        )).ToList();
    }
}

public record UpsertRestaurantModifierGroupCommand(
    int? Id,
    string Name,
    string SelectionType = "Multiple",
    bool IsRequired = false,
    int DisplayOrder = 0,
    bool IsActive = true,
    List<ModifierOptionInput>? Options = null) : IRequest<RestaurantModifierGroupDto>;

public class UpsertRestaurantModifierGroupCommandHandler : IRequestHandler<UpsertRestaurantModifierGroupCommand, RestaurantModifierGroupDto>
{
    private readonly IApplicationDbContext _context;

    public UpsertRestaurantModifierGroupCommandHandler(IApplicationDbContext context) => _context = context;

    public async Task<RestaurantModifierGroupDto> Handle(
        UpsertRestaurantModifierGroupCommand request,
        CancellationToken cancellationToken)
    {
        var trimmedName = (request.Name ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(trimmedName))
        {
            throw new BusinessRuleValidationException("MODIFIER_GROUP_NAME_REQUIRED", "اسم مجموعة الإضافات مطلوب.");
        }

        var duplicate = await _context.RestaurantModifierGroups
            .AnyAsync(g => g.Id != (request.Id ?? 0) && g.Name.ToLower() == trimmedName.ToLower(), cancellationToken);
        if (duplicate)
        {
            throw new BusinessRuleValidationException("MODIFIER_GROUP_EXISTS", $"مجموعة الإضافات '{trimmedName}' مسجلة مسبقاً.");
        }

        var options = request.Options ?? new List<ModifierOptionInput>();
        if (options.Count == 0)
        {
            throw new BusinessRuleValidationException("MODIFIER_OPTIONS_REQUIRED", "يجب إضافة خيار واحد على الأقل داخل المجموعة.");
        }

        RestaurantModifierGroup group;
        if (request.Id.HasValue && request.Id.Value > 0)
        {
            group = await _context.RestaurantModifierGroups
                .Include(g => g.Options)
                .FirstOrDefaultAsync(g => g.Id == request.Id.Value, cancellationToken)
                ?? throw new EntityNotFoundException(nameof(RestaurantModifierGroup), request.Id.Value);

            group.UpdateDetails(trimmedName, request.SelectionType, request.IsRequired, request.DisplayOrder, request.IsActive);
            group.ClearOptionsForReplace(DateTime.UtcNow);
        }
        else
        {
            group = new RestaurantModifierGroup(trimmedName, request.SelectionType, request.IsRequired, request.DisplayOrder, request.IsActive);
            _context.RestaurantModifierGroups.Add(group);
        }

        var idx = 0;
        foreach (var opt in options)
        {
            group.AddOption(opt.Name, opt.ExtraPrice, opt.IsAvailable, opt.DisplayOrder > 0 ? opt.DisplayOrder : idx++);
        }

        await _context.SaveChangesAsync(cancellationToken);

        return new RestaurantModifierGroupDto(
            group.Id,
            group.Name,
            group.SelectionType,
            group.IsRequired,
            group.DisplayOrder,
            group.IsActive,
            group.Options
                .Where(o => !o.IsDeleted)
                .OrderBy(o => o.DisplayOrder)
                .ThenBy(o => o.Id)
                .Select(o => new RestaurantModifierOptionDto(o.Id, o.Name, o.ExtraPrice, o.IsAvailable, o.DisplayOrder))
                .ToList());
    }
}

public record DeleteRestaurantModifierGroupCommand(int Id) : IRequest;

public class DeleteRestaurantModifierGroupCommandHandler : IRequestHandler<DeleteRestaurantModifierGroupCommand>
{
    private readonly IApplicationDbContext _context;

    public DeleteRestaurantModifierGroupCommandHandler(IApplicationDbContext context) => _context = context;

    public async Task Handle(DeleteRestaurantModifierGroupCommand request, CancellationToken cancellationToken)
    {
        var group = await _context.RestaurantModifierGroups
            .Include(g => g.Options)
            .FirstOrDefaultAsync(g => g.Id == request.Id, cancellationToken)
            ?? throw new EntityNotFoundException(nameof(RestaurantModifierGroup), request.Id);

        var now = DateTime.UtcNow;
        group.IsDeleted = true;
        group.DeletedAtUtc = now;
        foreach (var opt in group.Options)
        {
            opt.IsDeleted = true;
            opt.DeletedAtUtc = now;
        }

        await _context.SaveChangesAsync(cancellationToken);
    }
}

public record SeedDefaultRestaurantModifierGroupsCommand : IRequest<IReadOnlyList<RestaurantModifierGroupDto>>;

public class SeedDefaultRestaurantModifierGroupsCommandHandler : IRequestHandler<SeedDefaultRestaurantModifierGroupsCommand, IReadOnlyList<RestaurantModifierGroupDto>>
{
    private readonly IApplicationDbContext _context;

    public SeedDefaultRestaurantModifierGroupsCommandHandler(IApplicationDbContext context) => _context = context;

    public async Task<IReadOnlyList<RestaurantModifierGroupDto>> Handle(
        SeedDefaultRestaurantModifierGroupsCommand request,
        CancellationToken cancellationToken)
    {
        var hasExisting = await _context.RestaurantModifierGroups.AnyAsync(cancellationToken);
        if (!hasExisting)
        {
            var cheese = new RestaurantModifierGroup("إضافات الجبنة", "Multiple", false, 1, true);
            cheese.AddOption("شريحة جبنة شيدر", 15m, true, 1);
            cheese.AddOption("جبنة موتزاريلا إضافية", 20m, true, 2);
            cheese.AddOption("صوص جبنة شيدر ساخن", 25m, true, 3);

            var sauces = new RestaurantModifierGroup("الصوصات الجانبية", "Multiple", false, 2, true);
            sauces.AddOption("صوص باربيكيو", 10m, true, 1);
            sauces.AddOption("صوص رانش", 12m, true, 2);
            sauces.AddOption("صوص ثومية", 10m, true, 3);
            sauces.AddOption("هالبينو حار", 8m, true, 4);

            var cooking = new RestaurantModifierGroup("درجة التسوية", "Single", false, 3, true);
            cooking.AddOption("تسوية كاملة (Well Done)", 0m, true, 1);
            cooking.AddOption("تسوية متوسطة (Medium)", 0m, true, 2);
            cooking.AddOption("مشوي على الفحم زيادة", 0m, true, 3);

            var combo = new RestaurantModifierGroup("مشروب ومقرمشات", "Multiple", false, 4, true);
            combo.AddOption("بطاطس مقلية وسط", 25m, true, 1);
            combo.AddOption("بطاطس بالجبنة", 40m, true, 2);
            combo.AddOption("كانز مشروب غازي", 20m, true, 3);

            _context.RestaurantModifierGroups.AddRange(cheese, sauces, cooking, combo);
            await _context.SaveChangesAsync(cancellationToken);
        }

        return await new GetRestaurantModifierGroupsQueryHandler(_context)
            .Handle(new GetRestaurantModifierGroupsQuery(false), cancellationToken);
    }
}
