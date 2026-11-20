using PosSystem.Domain.Common;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Coarse-grained section permission assigned to an AppUser.
/// Selecting a section confers all functional capabilities in that section.
/// </summary>
public class UserSectionPermission : BaseEntity<int>
{
    public int UserId { get; private set; }
    public string SectionKey { get; private set; } = string.Empty;
    public DateTime AssignedAtUtc { get; private set; }
    public int? AssignedByUserId { get; private set; }

    // Navigation properties
    public virtual AppUser? User { get; private set; }
    public virtual AppUser? AssignedByUser { get; private set; }

    // EF Core constructor
    protected UserSectionPermission() { }

    public UserSectionPermission(int userId, string sectionKey, DateTime assignedAtUtc, int? assignedByUserId = null)
    {
        if (userId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_USER_ID", "Valid user ID is required.");
        }

        if (string.IsNullOrWhiteSpace(sectionKey))
        {
            throw new BusinessRuleValidationException("SECTION_KEY_REQUIRED", "Section key is required.");
        }

        var trimmedKey = sectionKey.Trim();
        if (!Sections.All.Contains(trimmedKey))
        {
            throw new BusinessRuleValidationException("INVALID_SECTION_KEY", $"Section key '{sectionKey}' is not supported.");
        }

        if (assignedByUserId.HasValue && assignedByUserId.Value <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_ASSIGNER_ID", "Assigner user ID must be positive.");
        }

        UserId = userId;
        SectionKey = trimmedKey;
        AssignedAtUtc = assignedAtUtc;
        AssignedByUserId = assignedByUserId;
    }
}
