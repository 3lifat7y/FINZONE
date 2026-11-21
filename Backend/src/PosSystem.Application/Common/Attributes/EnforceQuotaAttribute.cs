namespace PosSystem.Application.Common.Attributes;

[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method, AllowMultiple = false, Inherited = true)]
public class EnforceQuotaAttribute : Attribute
{
    public string MetricCode { get; }
    public int Quantity { get; }

    public EnforceQuotaAttribute(string metricCode, int quantity = 1)
    {
        MetricCode = metricCode?.Trim() ?? string.Empty;
        Quantity = quantity > 0 ? quantity : 1;
    }
}
