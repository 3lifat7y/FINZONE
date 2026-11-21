using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Platform-level commercial subscription plan definition.
/// All plans are seeded in Draft/Inactive state (IsActive = false) until explicit owner approval.
/// </summary>
public class SubscriptionPlan : AuditableEntity<Guid>, IAggregateRoot
{
    public string Name { get; private set; } = string.Empty;
    public string Code { get; private set; } = string.Empty;
    public string? Description { get; private set; }
    public decimal MonthlyPrice { get; private set; } = 0.00m;
    public decimal AnnualPrice { get; private set; } = 0.00m;
    public int MaxProducts { get; private set; } = 500;
    public int MaxUsers { get; private set; } = 2;
    public int MaxMonthlyAiScans { get; private set; } = 0;
    public int MaxBranches { get; private set; } = 1;
    public bool IsActive { get; private set; } = false;
    public int TrialDays { get; private set; } = 14;

    private readonly List<PlanFeature> _features = [];
    public virtual IReadOnlyCollection<PlanFeature> Features => _features.AsReadOnly();

    protected SubscriptionPlan() { }

    public SubscriptionPlan(
        Guid id,
        string name,
        string code,
        string? description,
        decimal monthlyPrice,
        decimal annualPrice,
        int maxProducts,
        int maxUsers,
        int maxMonthlyAiScans = 0,
        int maxBranches = 1,
        bool isActive = false,
        int trialDays = 14)
    {
        if (id == Guid.Empty)
            throw new BusinessRuleValidationException("INVALID_PLAN_ID", "Plan ID cannot be empty.");

        Id = id;
        SetName(name);
        SetCode(code);
        Description = description?.Trim();
        SetPricing(monthlyPrice, annualPrice);
        SetQuotas(maxProducts, maxUsers, maxMonthlyAiScans, maxBranches);
        IsActive = isActive;
        TrialDays = trialDays >= 0 ? trialDays : 14;
    }

    public SubscriptionPlan(
        string name,
        string code,
        string? description,
        decimal monthlyPrice,
        decimal annualPrice,
        int maxProducts,
        int maxUsers,
        int maxMonthlyAiScans = 0,
        int maxBranches = 1,
        bool isActive = false,
        int trialDays = 14)
        : this(Guid.NewGuid(), name, code, description, monthlyPrice, annualPrice, maxProducts, maxUsers, maxMonthlyAiScans, maxBranches, isActive, trialDays)
    {
    }

    public void SetName(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new BusinessRuleValidationException("PLAN_NAME_REQUIRED", "Plan name is required.");

        var trimmed = name.Trim();
        if (trimmed.Length < 2 || trimmed.Length > 100)
            throw new BusinessRuleValidationException("INVALID_PLAN_NAME_LENGTH", "Plan name must be between 2 and 100 characters.");

        Name = trimmed;
    }

    public void SetCode(string code)
    {
        if (string.IsNullOrWhiteSpace(code))
            throw new BusinessRuleValidationException("PLAN_CODE_REQUIRED", "Plan code is required.");

        var trimmed = code.Trim();
        if (trimmed.Length < 2 || trimmed.Length > 50)
            throw new BusinessRuleValidationException("INVALID_PLAN_CODE_LENGTH", "Plan code must be between 2 and 50 characters.");

        Code = trimmed;
    }

    public void SetPricing(decimal monthlyPrice, decimal annualPrice)
    {
        if (monthlyPrice < 0 || annualPrice < 0)
            throw new BusinessRuleValidationException("INVALID_PLAN_PRICE", "Plan prices cannot be negative.");

        MonthlyPrice = monthlyPrice;
        AnnualPrice = annualPrice;
    }

    public void SetQuotas(int maxProducts, int maxUsers, int maxMonthlyAiScans, int maxBranches)
    {
        if (maxProducts < -1)
            throw new BusinessRuleValidationException("INVALID_PRODUCT_QUOTA", "Max products quota must be >= -1 (-1 indicates unlimited).");
        if (maxUsers < 1)
            throw new BusinessRuleValidationException("INVALID_USER_QUOTA", "Max users quota must be at least 1.");
        if (maxMonthlyAiScans < 0)
            throw new BusinessRuleValidationException("INVALID_AI_QUOTA", "Monthly AI scans must be non-negative.");
        if (maxBranches < 1)
            throw new BusinessRuleValidationException("INVALID_BRANCH_QUOTA", "Max branches must be at least 1.");

        MaxProducts = maxProducts;
        MaxUsers = maxUsers;
        MaxMonthlyAiScans = maxMonthlyAiScans;
        MaxBranches = maxBranches;
    }

    public void Activate() => IsActive = true;
    public void Deactivate() => IsActive = false;

    public void AddFeature(string featureCode, bool isIncluded = true)
    {
        if (string.IsNullOrWhiteSpace(featureCode))
            throw new BusinessRuleValidationException("FEATURE_CODE_REQUIRED", "Feature code cannot be empty.");

        var normalized = featureCode.Trim().ToLowerInvariant();
        if (_features.Any(f => f.FeatureCode.Equals(normalized, StringComparison.OrdinalIgnoreCase)))
            return;

        _features.Add(new PlanFeature(Id, normalized, isIncluded));
    }

    public void RemoveFeature(string featureCode)
    {
        var existing = _features.FirstOrDefault(f => f.FeatureCode.Equals(featureCode, StringComparison.OrdinalIgnoreCase));
        if (existing != null)
        {
            _features.Remove(existing);
        }
    }
}
