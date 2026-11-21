namespace PosSystem.Application.Contracts.Payment;

public interface IPaymentProvider
{
    string ProviderCode { get; }
    string DisplayName { get; }
    string ProviderType { get; }
}
