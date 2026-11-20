namespace PosSystem.Domain.Exceptions;

/// <summary>
/// Thrown when an expected domain entity does not exist.
/// </summary>
public class EntityNotFoundException : DomainException
{
    public string EntityName { get; }
    public object Key { get; }

    public EntityNotFoundException(string entityName, object key)
        : base("ENTITY_NOT_FOUND", $"Entity '{entityName}' with identifier '{key}' was not found.")
    {
        EntityName = entityName;
        Key = key;
    }
}
