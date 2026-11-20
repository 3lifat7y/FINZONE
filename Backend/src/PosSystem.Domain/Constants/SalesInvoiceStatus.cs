namespace PosSystem.Domain.Constants;

public static class SalesInvoiceStatus
{
    public const string Draft = "Draft";
    public const string Completed = "Completed";
    public const string Cancelled = "Cancelled";

    public static readonly IReadOnlyList<string> All = new[] { Draft, Completed, Cancelled };
}
