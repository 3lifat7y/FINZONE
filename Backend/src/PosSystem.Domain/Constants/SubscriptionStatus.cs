namespace PosSystem.Domain.Constants;

/// <summary>
/// Authoritative subscription lifecycle status values.
/// </summary>
public static class SubscriptionStatus
{
    public const string Draft = "Draft";
    public const string Trial = "Trial";
    public const string Active = "Active";
    public const string PastDue = "PastDue";
    public const string Suspended = "Suspended";
    public const string Cancelled = "Cancelled";
    public const string Expired = "Expired";

    public static readonly IReadOnlyCollection<string> All = new[]
    {
        Draft,
        Trial,
        Active,
        PastDue,
        Suspended,
        Cancelled,
        Expired
    };

    public static readonly IReadOnlyCollection<string> OperationalStatuses = new[]
    {
        Trial,
        Active,
        PastDue
    };
}
