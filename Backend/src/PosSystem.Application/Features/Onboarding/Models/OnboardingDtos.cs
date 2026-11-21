namespace PosSystem.Application.Features.Onboarding.Models;

public record ServiceCatalogDto(
    string Code,
    string Name,
    string NameAr,
    string Description,
    string DescriptionAr,
    string Icon,
    bool IsAvailable,
    string StatusBadge
);

public record BusinessSubtypeDto(
    string Code,
    string IndustryCode,
    string Name,
    string NameAr,
    string? Description,
    string? DescriptionAr,
    int DisplayOrder,
    IReadOnlyList<string> DefaultCapabilities,
    string DefaultConfigurationsJson
);

public record IndustryDto(
    string Code,
    string Name,
    string NameAr,
    string? Description,
    string? DescriptionAr,
    string Icon,
    int DisplayOrder,
    IReadOnlyList<BusinessSubtypeDto> Subtypes
);

public record OnboardingPlanDto(
    Guid Id,
    string Code,
    string Name,
    string NameAr,
    decimal MonthlyPrice,
    decimal AnnualPrice,
    int MaxProducts,
    int MaxUsers,
    int MaxBranches,
    int MaxMonthlyAiScans,
    int TrialDays,
    IReadOnlyList<string> Features,
    bool IsRecommended
);
