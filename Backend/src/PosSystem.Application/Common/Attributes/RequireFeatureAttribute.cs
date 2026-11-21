namespace PosSystem.Application.Common.Attributes;

[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method, AllowMultiple = true, Inherited = true)]
public class RequireFeatureAttribute : Attribute
{
    public string FeatureCode { get; }

    public RequireFeatureAttribute(string featureCode)
    {
        FeatureCode = featureCode?.Trim().ToLowerInvariant() ?? string.Empty;
    }
}
