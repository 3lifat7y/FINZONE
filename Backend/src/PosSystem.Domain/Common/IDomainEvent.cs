namespace PosSystem.Domain.Common;

/// <summary>
/// Marker interface for domain events emitted by aggregate roots and entities.
/// </summary>
public interface IDomainEvent
{
    DateTime OccurredOnUtc { get; }
}
