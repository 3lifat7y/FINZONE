namespace PosSystem.Domain.Constants;

/// <summary>
/// Authoritative platform-level role definitions.
/// Platform roles are strictly separate from store memberships.
/// </summary>
public static class PlatformRoles
{
    public const string SuperAdmin = "SuperAdmin";

    public static readonly IReadOnlyCollection<string> All = new[]
    {
        SuperAdmin
    };
}
