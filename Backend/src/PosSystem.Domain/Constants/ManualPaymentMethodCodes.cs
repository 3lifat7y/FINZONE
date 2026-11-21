namespace PosSystem.Domain.Constants;

public static class ManualPaymentMethodCodes
{
    public const string VodafoneCash = "VodafoneCash";
    public const string InstaPay = "InstaPay";
    public const string WhatsApp = "WhatsApp";

    public static readonly IReadOnlyCollection<string> All = new[]
    {
        VodafoneCash,
        InstaPay,
        WhatsApp
    };
}
