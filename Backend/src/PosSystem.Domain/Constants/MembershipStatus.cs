namespace PosSystem.Domain.Constants;

/// <summary>
/// Authoritative lifecycle statuses for TenantMembership.
/// </summary>
public static class MembershipStatus
{
    public const string PendingPinEnrollment = "PendingPinEnrollment";
    public const string Active = "Active";
    public const string Suspended = "Suspended";
    public const string Deactivated = "Deactivated";

    public static readonly IReadOnlyCollection<string> All = new[]
    {
        PendingPinEnrollment,
        Active,
        Suspended,
        Deactivated
    };
}
