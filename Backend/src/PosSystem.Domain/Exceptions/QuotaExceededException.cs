namespace PosSystem.Domain.Exceptions;

public class QuotaExceededException : DomainException
{
    public string MetricCode { get; }
    public int CurrentUsage { get; }
    public int MaxLimit { get; }

    public QuotaExceededException(string metricCode, int currentUsage, int maxLimit)
        : base("USAGE_QUOTA_EXCEEDED", $"The quota for '{metricCode}' has been exceeded. Current: {currentUsage}, Limit: {maxLimit}.")
    {
        MetricCode = metricCode;
        CurrentUsage = currentUsage;
        MaxLimit = maxLimit;
    }
}
