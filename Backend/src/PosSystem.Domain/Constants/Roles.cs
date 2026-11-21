namespace PosSystem.Domain.Constants;

/// <summary>
/// Authoritative role definitions for FINZONE POS.
/// </summary>
public static class Roles
{
    public const string Admin = "Admin";
    public const string User = "User";

    public static readonly IReadOnlyCollection<string> All = new[] { Admin, User };
}
