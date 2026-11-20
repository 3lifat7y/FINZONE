namespace PosSystem.Domain.Exceptions;

/// <summary>
/// Thrown when an invariant business rule is violated.
/// </summary>
public class BusinessRuleValidationException : DomainException
{
    public BusinessRuleValidationException(string message)
        : base("BUSINESS_RULE_VIOLATION", message)
    {
    }

    public BusinessRuleValidationException(string code, string message)
        : base(code, message)
    {
    }
}
