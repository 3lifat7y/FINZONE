namespace PosSystem.Domain.Exceptions;

public class InvalidSubscriptionStateException : DomainException
{
    public string CurrentStatus { get; }
    public string TargetStatus { get; }

    public InvalidSubscriptionStateException(string currentStatus, string targetStatus, string message)
        : base("INVALID_SUBSCRIPTION_STATE_TRANSITION", message)
    {
        CurrentStatus = currentStatus;
        TargetStatus = targetStatus;
    }
}
