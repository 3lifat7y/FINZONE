using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Master classification hierarchy for organizing perfumes and cosmetics in Younes Perfumes & Cosmetics.
/// </summary>
public class Category : AuditableEntity<int>, IAggregateRoot, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string Name { get; private set; } = string.Empty;
    public string? Description { get; private set; }

    // EF Core parameterless constructor
    protected Category() { }

    public Category(string name, string? description = null)
    {
        SetName(name);
        SetDescription(description);
    }

    public void UpdateDetails(string name, string? description)
    {
        SetName(name);
        SetDescription(description);
    }

    private void SetName(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new BusinessRuleValidationException("CATEGORY_NAME_REQUIRED", "Category name is required.");
        }

        var trimmed = name.Trim();
        if (trimmed.Length < 2 || trimmed.Length > 100)
        {
            throw new BusinessRuleValidationException("INVALID_CATEGORY_NAME_LENGTH", "Category name must be between 2 and 100 characters.");
        }

        Name = trimmed;
    }

    private void SetDescription(string? description)
    {
        Description = string.IsNullOrWhiteSpace(description) ? null : description.Trim();

        if (Description?.Length > 500)
        {
            throw new BusinessRuleValidationException("INVALID_CATEGORY_DESCRIPTION_LENGTH", "Category description cannot exceed 500 characters.");
        }
    }
}
