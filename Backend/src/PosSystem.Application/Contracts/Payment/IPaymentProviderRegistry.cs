namespace PosSystem.Application.Contracts.Payment;

public interface IPaymentProviderRegistry
{
    IPaymentProvider GetProvider(string providerCode);
    TProvider GetProvider<TProvider>(string providerCode) where TProvider : IPaymentProvider;
    IReadOnlyCollection<IPaymentProvider> GetAllProviders();
    IReadOnlyCollection<IManualPaymentProvider> GetManualProviders();
}
