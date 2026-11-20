using FluentAssertions;
using PosSystem.Domain.Common;

namespace PosSystem.UnitTests.Domain;

public class BaseEntityTests
{
    private class TestEntity : BaseEntity<int>
    {
        public TestEntity(int id)
        {
            Id = id;
        }
    }

    private class TestDomainEvent : IDomainEvent
    {
        public DateTime OccurredOnUtc { get; } = DateTime.UtcNow;
    }

    [Fact]
    public void BaseEntity_ShouldAddAndClear_DomainEvents()
    {
        var entity = new TestEntity(1);
        var domainEvent = new TestDomainEvent();

        entity.AddDomainEvent(domainEvent);
        entity.DomainEvents.Should().ContainSingle().Which.Should().Be(domainEvent);

        entity.ClearDomainEvents();
        entity.DomainEvents.Should().BeEmpty();
    }

    [Fact]
    public void BaseEntity_ShouldRemove_SpecificDomainEvent()
    {
        var entity = new TestEntity(1);
        var event1 = new TestDomainEvent();
        var event2 = new TestDomainEvent();

        entity.AddDomainEvent(event1);
        entity.AddDomainEvent(event2);
        entity.DomainEvents.Should().HaveCount(2);

        entity.RemoveDomainEvent(event1);
        entity.DomainEvents.Should().ContainSingle().Which.Should().Be(event2);
    }
}
