using PosSystem.Domain.Common;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// User identity entity representing interactive POS operators, administrators, and audit actors.
/// Identified by mobile phone number and cryptographically hashed password.
/// </summary>
public class AppUser : AuditableEntity<int>, IAggregateRoot
{
    public string Username { get; private set; } = string.Empty;
    public string PhoneNumber { get; private set; } = string.Empty;
    public string FullName { get; private set; } = string.Empty;
    public string PasswordHash { get; private set; } = string.Empty;
    public string Role { get; private set; } = Roles.Admin;
    public bool IsActive { get; private set; } = true;

    // Navigation properties
    public virtual ICollection<UserSectionPermission> SectionPermissions { get; private set; } = new List<UserSectionPermission>();
    public virtual ICollection<TenantMembership> Memberships { get; private set; } = new List<TenantMembership>();

    // EF Core parameterless constructor
    protected AppUser() { }

    public AppUser(string username, string phoneNumber, string fullName, string passwordHash, string role = Roles.User)
    {
        SetUsername(username);
        SetPhoneNumber(phoneNumber);
        SetFullName(fullName);
        SetPasswordHash(passwordHash);
        SetRole(role);
        IsActive = true;
    }

    // Overload for backwards compatibility with tests and seeders
    public AppUser(string username, string passwordHash, string role = Roles.Admin)
        : this(username, username.Length >= 7 && username.Length <= 20 ? username : "010" + Math.Abs(username.GetHashCode() % 90000000 + 10000000), username, passwordHash, role)
    {
    }

    public void SetRole(string role)
    {
        if (string.IsNullOrWhiteSpace(role))
        {
            throw new BusinessRuleValidationException("USER_ROLE_REQUIRED", "User role is required.");
        }

        if (!Roles.All.Contains(role))
        {
            throw new BusinessRuleValidationException("INVALID_USER_ROLE", $"Role '{role}' is not supported. Supported roles: {string.Join(", ", Roles.All)}.");
        }

        Role = role;
    }

    public void Deactivate()
    {
        IsActive = false;
    }

    public void Activate()
    {
        IsActive = true;
    }

    public void UpdateProfile(string fullName, string phoneNumber)
    {
        SetFullName(fullName);
        SetPhoneNumber(phoneNumber);
    }

    public void SetPasswordHash(string passwordHash)
    {
        if (string.IsNullOrWhiteSpace(passwordHash))
        {
            throw new BusinessRuleValidationException("PASSWORD_HASH_REQUIRED", "Password hash cannot be empty.");
        }

        PasswordHash = passwordHash;
    }

    public void SetPhoneNumber(string phoneNumber)
    {
        if (string.IsNullOrWhiteSpace(phoneNumber))
        {
            throw new BusinessRuleValidationException("PHONE_NUMBER_REQUIRED", "Phone number is required.");
        }

        var normalized = NormalizePhoneNumber(phoneNumber);
        if (normalized.Length < 7 || normalized.Length > 20)
        {
            throw new BusinessRuleValidationException("INVALID_PHONE_NUMBER_LENGTH", "Phone number must be between 7 and 20 characters.");
        }

        PhoneNumber = normalized;
    }

    public void SetFullName(string fullName)
    {
        if (string.IsNullOrWhiteSpace(fullName))
        {
            throw new BusinessRuleValidationException("FULL_NAME_REQUIRED", "Full name is required.");
        }

        var trimmed = fullName.Trim();
        if (trimmed.Length < 2 || trimmed.Length > 100)
        {
            throw new BusinessRuleValidationException("INVALID_FULL_NAME_LENGTH", "Full name must be between 2 and 100 characters.");
        }

        FullName = trimmed;
    }

    private void SetUsername(string username)
    {
        if (string.IsNullOrWhiteSpace(username))
        {
            throw new BusinessRuleValidationException("USERNAME_REQUIRED", "Username cannot be empty.");
        }

        var trimmed = username.Trim();
        if (trimmed.Length < 3 || trimmed.Length > 100)
        {
            throw new BusinessRuleValidationException("INVALID_USERNAME_LENGTH", "Username must be between 3 and 100 characters.");
        }

        Username = trimmed;
    }

    public static string NormalizePhoneNumber(string phone)
    {
        if (string.IsNullOrWhiteSpace(phone)) return string.Empty;
        var trimmed = phone.Trim();
        var cleaned = new string(trimmed.Where(c => !char.IsWhiteSpace(c) && c != '-' && c != '(' && c != ')').ToArray());
        if (cleaned.StartsWith("+20"))
        {
            cleaned = "0" + cleaned.Substring(3);
        }
        else if (cleaned.StartsWith("0020"))
        {
            cleaned = "0" + cleaned.Substring(4);
        }
        else if (cleaned.StartsWith("20") && cleaned.Length == 12)
        {
            cleaned = "0" + cleaned.Substring(2);
        }
        return cleaned;
    }
}
