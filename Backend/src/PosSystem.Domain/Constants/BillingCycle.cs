namespace PosSystem.Domain.Constants;

public static class BillingCycle
{
    public const string Monthly = "Monthly";
    public const string Annual = "Annual";
    public const string Lifetime = "Lifetime";

    public static readonly IReadOnlyCollection<string> All = new[]
    {
        Monthly,
        Annual,
        Lifetime
    };
}
