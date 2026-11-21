namespace PosSystem.Domain.Constants;

public static class PaymentProviderType
{
    public const string Manual = "Manual";
    public const string AutomatedGateway = "AutomatedGateway";

    public static readonly IReadOnlyCollection<string> All = new[]
    {
        Manual,
        AutomatedGateway
    };
}
