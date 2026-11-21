namespace PosSystem.Domain.Constants;

public static class BillingInvoiceStatus
{
    public const string Draft = "Draft";
    public const string PendingPayment = "PendingPayment";
    public const string PendingReview = "PendingReview";
    public const string Paid = "Paid";
    public const string Failed = "Failed";
    public const string Void = "Void";
    public const string Refunded = "Refunded";

    public static readonly IReadOnlyCollection<string> All = new[]
    {
        Draft,
        PendingPayment,
        PendingReview,
        Paid,
        Failed,
        Void,
        Refunded
    };
}
