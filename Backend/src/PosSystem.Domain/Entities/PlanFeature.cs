using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Mapping between a subscription plan and an entitled feature capability.
/// </summary>
public class PlanFeature : BaseEntity<Guid>
{
    public Guid PlanId { get; private set; }
    public string FeatureCode { get; private set; } = string.Empty;
    public bool IsIncluded { get; private set; } = true;
    public DateTime CreatedAtUtc { get; private set; } = DateTime.UtcNow;

    protected PlanFeature() { }

    public PlanFeature(Guid planId, string featureCode, bool isIncluded = true)
    {
        if (planId == Guid.Empty)
            throw new BusinessRuleValidationException("INVALID_PLAN_ID", "PlanId cannot be empty.");
        if (string.IsNullOrWhiteSpace(featureCode))
            throw new BusinessRuleValidationException("FEATURE_CODE_REQUIRED", "Feature code cannot be empty.");

        Id = Guid.NewGuid();
        PlanId = planId;
        FeatureCode = featureCode.Trim().ToLowerInvariant();
        IsIncluded = isIncluded;
        CreatedAtUtc = DateTime.UtcNow;
    }
}
