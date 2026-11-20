namespace PosSystem.Domain.Constants;

public static class SalesInvoiceStatus
{
    public const string Draft = "Draft";
    public const string Completed = "Completed";

    public static readonly IReadOnlyList<string> All = new[] { Draft, Completed };
}
