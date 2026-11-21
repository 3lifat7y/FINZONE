namespace PosSystem.Domain.Exceptions;

public class EntitlementException : DomainException
{
    public string FeatureCode { get; }

    public EntitlementException(string code, string featureCode, string message)
        : base(code, message)
    {
        FeatureCode = featureCode;
    }
}
