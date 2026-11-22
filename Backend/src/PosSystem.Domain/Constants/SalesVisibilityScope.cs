namespace PosSystem.Domain.Constants;

public static class SalesVisibilityScope
{
    public const string AllSales = "AllSales";
    public const string OwnSalesOnly = "OwnSalesOnly";

    public static readonly IReadOnlyList<string> All = new[]
    {
        AllSales,
        OwnSalesOnly
    };
}
