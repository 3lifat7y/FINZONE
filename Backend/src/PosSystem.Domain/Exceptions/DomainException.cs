namespace PosSystem.Domain.Exceptions;

/// <summary>
/// Base exception for domain violations and invariant failures.
/// </summary>
public abstract class DomainException : Exception
{
    public string Code { get; }
    public string ErrorCode => Code;

    protected DomainException(string code, string message) : base(message)
    {
        Code = code;
    }

    protected DomainException(string code, string message, Exception innerException) : base(message, innerException)
    {
        Code = code;
    }
}
