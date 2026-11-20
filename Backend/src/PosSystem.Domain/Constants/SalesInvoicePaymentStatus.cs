namespace PosSystem.Domain.Constants;

public static class SalesInvoicePaymentStatus
{
    public const string Unpaid = "Unpaid";
    public const string PartiallyPaid = "PartiallyPaid";
    public const string Paid = "Paid";

    public static readonly IReadOnlyList<string> All = new[] { Unpaid, PartiallyPaid, Paid };
}
