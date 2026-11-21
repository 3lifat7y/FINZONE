namespace PosSystem.Domain.Constants;

public static class PaymentTransactionStatus
{
    public const string PendingSubmission = "PendingSubmission";
    public const string PendingReview = "PendingReview";
    public const string Approved = "Approved";
    public const string Rejected = "Rejected";
    public const string Cancelled = "Cancelled";

    public static readonly IReadOnlyCollection<string> All = new[]
    {
        PendingSubmission,
        PendingReview,
        Approved,
        Rejected,
        Cancelled
    };
}
