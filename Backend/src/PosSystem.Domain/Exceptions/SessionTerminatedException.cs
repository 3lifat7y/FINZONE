namespace PosSystem.Domain.Exceptions;

/// <summary>
/// Thrown when an active request attempts to execute under an inactive, terminated, or locked terminal session.
/// Maps to HTTP 401 Unauthorized or HTTP 423 Locked.
/// </summary>
public class SessionTerminatedException : DomainException
{
    public bool IsLocked { get; }

    public SessionTerminatedException(string message = "Terminal session is terminated or invalid.", bool isLocked = false)
        : base(isLocked ? "SESSION_LOCKED" : "SESSION_TERMINATED", message)
    {
        IsLocked = isLocked;
    }
}
