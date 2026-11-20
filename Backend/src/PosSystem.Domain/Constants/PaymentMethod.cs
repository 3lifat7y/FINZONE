namespace PosSystem.Domain.Constants;

public static class PaymentMethod
{
    public const string Cash = "Cash";
    public const string ElectronicWallet = "ElectronicWallet";

    public static readonly IReadOnlyList<string> All = new[] { Cash, ElectronicWallet };
}
