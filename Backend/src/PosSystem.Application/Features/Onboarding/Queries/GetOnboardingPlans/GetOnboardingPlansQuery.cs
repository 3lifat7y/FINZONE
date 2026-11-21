using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Onboarding.Models;

namespace PosSystem.Application.Features.Onboarding.Queries.GetOnboardingPlans;

public record GetOnboardingPlansQuery : IRequest<IReadOnlyList<OnboardingPlanDto>>;

public class GetOnboardingPlansQueryHandler : IRequestHandler<GetOnboardingPlansQuery, IReadOnlyList<OnboardingPlanDto>>
{
    private readonly IApplicationDbContext _context;

    public GetOnboardingPlansQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<IReadOnlyList<OnboardingPlanDto>> Handle(GetOnboardingPlansQuery request, CancellationToken cancellationToken)
    {
        // Onboarding displays the standard tiers for 14-day free trial registration regardless of commercial IsActive flag
        var plans = await _context.SubscriptionPlans
            .IgnoreQueryFilters()
            .Include(p => p.Features)
            .OrderBy(p => p.MonthlyPrice)
            .ToListAsync(cancellationToken);

        return plans.Select(p => new OnboardingPlanDto(
            Id: p.Id,
            Code: p.Code,
            Name: p.Name,
            NameAr: GetArabicPlanName(p.Code),
            MonthlyPrice: p.MonthlyPrice,
            AnnualPrice: p.AnnualPrice,
            MaxProducts: p.MaxProducts,
            MaxUsers: p.MaxUsers,
            MaxBranches: p.MaxBranches,
            MaxMonthlyAiScans: p.MaxMonthlyAiScans,
            TrialDays: 14,
            Features: p.Features.Select(f => f.FeatureCode).ToList(),
            IsRecommended: p.Code == "Professional"
        )).ToList();
    }

    private static string GetArabicPlanName(string code) => code switch
    {
        "Starter" => "الخطة الأساسية",
        "Professional" => "خطة المحترفين",
        "Enterprise" => "خطة المؤسسات",
        _ => code
    };
}
