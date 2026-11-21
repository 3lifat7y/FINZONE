namespace PosSystem.Domain.Constants;

/// <summary>
/// Status codes for Transactional Security Outbox messages.
/// </summary>
public static class SecurityOutboxStatus
{
    public const string Pending = "Pending";
    public const string Processing = "Processing";
    public const string Processed = "Processed";
    public const string DeadLetter = "DeadLetter";

    public static readonly IReadOnlyCollection<string> All = new[]
    {
        Pending,
        Processing,
        Processed,
        DeadLetter
    };
}
