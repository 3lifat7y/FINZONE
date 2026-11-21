namespace PosSystem.Domain.Constants;

public static class QuotaMetricCodes
{
    public const string ActiveProducts = "ActiveProducts";
    public const string ActiveUsers = "ActiveUsers";
    public const string MonthlyAiScans = "MonthlyAiScans";

    public static readonly IReadOnlyCollection<string> All = new[]
    {
        ActiveProducts,
        ActiveUsers,
        MonthlyAiScans
    };
}
