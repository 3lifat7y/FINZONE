using PosSystem.Application.Contracts.Payment;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Infrastructure.Services.Payments;

public class PaymentProviderRegistry : IPaymentProviderRegistry
{
    private readonly IEnumerable<IPaymentProvider> _providers;

    public PaymentProviderRegistry(IEnumerable<IPaymentProvider> providers)
    {
        _providers = providers;
    }

    public IPaymentProvider GetProvider(string providerCode)
    {
        if (string.IsNullOrWhiteSpace(providerCode))
            throw new BusinessRuleValidationException("PROVIDER_CODE_REQUIRED", "ProviderCode is required.");

        var provider = _providers.FirstOrDefault(p =>
            string.Equals(p.ProviderCode, providerCode.Trim(), StringComparison.OrdinalIgnoreCase));

        return provider ?? throw new BusinessRuleValidationException(
            "UNKNOWN_PAYMENT_PROVIDER",
            $"Payment provider '{providerCode}' is not supported or not registered.");
    }

    public TProvider GetProvider<TProvider>(string providerCode) where TProvider : IPaymentProvider
    {
        var provider = GetProvider(providerCode);
        if (provider is TProvider typedProvider)
        {
            return typedProvider;
        }

        throw new BusinessRuleValidationException(
            "INVALID_PROVIDER_TYPE",
            $"Provider '{providerCode}' does not implement requested contract {typeof(TProvider).Name}.");
    }

    public IReadOnlyCollection<IPaymentProvider> GetAllProviders()
    {
        return _providers.ToList();
    }

    public IReadOnlyCollection<IManualPaymentProvider> GetManualProviders()
    {
        return _providers.OfType<IManualPaymentProvider>().ToList();
    }
}
