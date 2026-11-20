namespace PosSystem.Domain.Constants;

public static class PurchaseInvoiceStatus
{
    public const string Draft = "Draft";
    public const string Received = "Received";
    public const string Cancelled = "Cancelled";

    public static readonly string[] All = [Draft, Received, Cancelled];
}
