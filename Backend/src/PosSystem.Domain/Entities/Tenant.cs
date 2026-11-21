using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Root multi-tenancy entity representing an isolated merchant/store subscriber.
/// </summary>
public class Tenant : BaseEntity<Guid>, IAggregateRoot
{
    public string Name { get; private set; } = string.Empty;
    public string Slug { get; private set; } = string.Empty;
    public bool IsActive { get; private set; } = true;
    public DateTime CreatedAtUtc { get; private set; } = DateTime.UtcNow;

    // Navigation properties
    public virtual ICollection<TenantMembership> Memberships { get; private set; } = new List<TenantMembership>();

    // EF Core parameterless constructor
    protected Tenant() { }

    public Tenant(Guid id, string name, string slug, bool isActive = true)
    {
        if (id == Guid.Empty)
        {
            throw new BusinessRuleValidationException("INVALID_TENANT_ID", "Tenant ID cannot be empty.");
        }

        Id = id;
        SetName(name);
        SetSlug(slug);
        IsActive = isActive;
        CreatedAtUtc = DateTime.UtcNow;
    }

    public Tenant(string name, string slug, bool isActive = true)
        : this(Guid.NewGuid(), name, slug, isActive)
    {
    }

    public void SetName(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new BusinessRuleValidationException("TENANT_NAME_REQUIRED", "Tenant name is required.");
        }

        var trimmed = name.Trim();
        if (trimmed.Length < 2 || trimmed.Length > 200)
        {
            throw new BusinessRuleValidationException("INVALID_TENANT_NAME_LENGTH", "Tenant name must be between 2 and 200 characters.");
        }

        Name = trimmed;
    }

    public void SetSlug(string slug)
    {
        if (string.IsNullOrWhiteSpace(slug))
        {
            throw new BusinessRuleValidationException("TENANT_SLUG_REQUIRED", "Tenant slug is required.");
        }

        var trimmed = slug.Trim().ToLowerInvariant();
        if (trimmed.Length < 2 || trimmed.Length > 100)
        {
            throw new BusinessRuleValidationException("INVALID_TENANT_SLUG_LENGTH", "Tenant slug must be between 2 and 100 characters.");
        }

        Slug = trimmed;
    }

    public void Activate() => IsActive = true;
    public void Deactivate() => IsActive = false;
}
