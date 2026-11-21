namespace PosSystem.Domain.Exceptions;

/// <summary>
/// Thrown when the required PIN pepper secret is unavailable (Key Vault outage, missing configuration).
/// Fails closed with HTTP 503 Service Unavailable without altering stored credentials.
/// </summary>
public class PepperProviderUnavailableException : DomainException
{
    public string PepperVersion { get; }

    public PepperProviderUnavailableException(string pepperVersion, string message = "PIN pepper secret provider is temporarily unavailable.")
        : base("PEPPER_PROVIDER_UNAVAILABLE", message)
    {
        PepperVersion = pepperVersion;
    }
}
