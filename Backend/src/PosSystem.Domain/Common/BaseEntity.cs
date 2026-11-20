namespace PosSystem.Domain.Common;

/// <summary>
/// Base class for all domain entities with a strongly-typed primary key.
/// </summary>
/// <typeparam name="TKey">Type of primary key.</typeparam>
public abstract class BaseEntity<TKey>
{
    public TKey Id { get; protected set; } = default!;

    private readonly List<IDomainEvent> _domainEvents = [];

    public IReadOnlyCollection<IDomainEvent> DomainEvents => _domainEvents.AsReadOnly();

    public void AddDomainEvent(IDomainEvent domainEvent)
    {
        _domainEvents.Add(domainEvent);
    }

    public void RemoveDomainEvent(IDomainEvent domainEvent)
    {
        _domainEvents.Remove(domainEvent);
    }

    public void ClearDomainEvents()
    {
        _domainEvents.Clear();
    }
}
