using System.Text.Json;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Onboarding.Models;

namespace PosSystem.Application.Features.Onboarding.Queries.GetOnboardingIndustries;

public record GetOnboardingIndustriesQuery : IRequest<IReadOnlyList<IndustryDto>>;

public class GetOnboardingIndustriesQueryHandler : IRequestHandler<GetOnboardingIndustriesQuery, IReadOnlyList<IndustryDto>>
{
    private readonly IApplicationDbContext _context;

    public GetOnboardingIndustriesQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<IReadOnlyList<IndustryDto>> Handle(GetOnboardingIndustriesQuery request, CancellationToken cancellationToken)
    {
        var industries = await _context.Industries
            .IgnoreQueryFilters()
            .Where(i => i.IsActive)
            .OrderBy(i => i.DisplayOrder)
            .Include(i => i.Subtypes.Where(s => s.IsActive).OrderBy(s => s.DisplayOrder))
            .ToListAsync(cancellationToken);

        return industries.Select(i => new IndustryDto(
            Code: i.Code,
            Name: i.Name,
            NameAr: i.NameAr,
            Description: i.Description,
            DescriptionAr: i.DescriptionAr,
            Icon: i.Icon,
            DisplayOrder: i.DisplayOrder,
            Subtypes: i.Subtypes.Select(s => new BusinessSubtypeDto(
                Code: s.Code,
                IndustryCode: s.IndustryCode,
                Name: s.Name,
                NameAr: s.NameAr,
                Description: s.Description,
                DescriptionAr: s.DescriptionAr,
                DisplayOrder: s.DisplayOrder,
                DefaultCapabilities: DeserializeList(s.DefaultCapabilitiesJson),
                DefaultConfigurationsJson: s.DefaultConfigurationsJson
            )).ToList()
        )).ToList();
    }

    private static IReadOnlyList<string> DeserializeList(string json)
    {
        try
        {
            return JsonSerializer.Deserialize<List<string>>(json) ?? [];
        }
        catch
        {
            return [];
        }
    }
}
