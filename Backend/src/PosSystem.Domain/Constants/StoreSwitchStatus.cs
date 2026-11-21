namespace PosSystem.Domain.Constants;

/// <summary>
/// Authoritative lifecycle statuses for StoreSwitchOperation.
/// </summary>
public static class StoreSwitchStatus
{
    public const string NotFound = "NotFound";
    public const string Processing = "Processing";
    public const string Committed = "Committed";
    public const string Completed = "Completed";
    public const string Expired = "Expired";
    public const string Compromised = "Compromised";

    public static readonly IReadOnlyCollection<string> All = new[]
    {
        NotFound,
        Processing,
        Committed,
        Completed,
        Expired,
        Compromised
    };
}
