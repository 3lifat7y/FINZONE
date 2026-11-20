using FluentAssertions;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Tenancy;

public class TenantContextTests
{
    [Fact]
    public void TenantContext_InitialState_ShouldBeUnresolved()
    {
        var context = new TenantContext();

        context.IsResolved.Should().BeFalse();
        context.TenantId.Should().BeNull();
        context.TenantSlug.Should().BeNull();
    }

    [Fact]
    public void SetTenant_WithValidGuid_ShouldResolveSuccessfully()
    {
        var context = new TenantContext();
        var tenantId = Guid.NewGuid();

        context.SetTenant(tenantId, "store-cairo");

        context.IsResolved.Should().BeTrue();
        context.TenantId.Should().Be(tenantId);
        context.TenantSlug.Should().Be("store-cairo");
    }

    [Fact]
    public void SetTenant_WithEmptyGuid_ShouldThrowArgumentException()
    {
        var context = new TenantContext();

        var act = () => context.SetTenant(Guid.Empty);

        act.Should().Throw<ArgumentException>()
            .WithMessage("*TenantId cannot be empty*");
    }

    [Fact]
    public void SetTenant_WhenAlreadyResolved_WithDifferentTenantId_ShouldThrowInvalidOperationException()
    {
        var context = new TenantContext();
        var initialTenant = Guid.NewGuid();
        var conflictingTenant = Guid.NewGuid();

        context.SetTenant(initialTenant, "store-1");

        var act = () => context.SetTenant(conflictingTenant, "store-2");

        act.Should().Throw<InvalidOperationException>()
            .WithMessage("*Tenant context is immutable once resolved for this request scope*");
    }

    [Fact]
    public void SetTenant_WhenAlreadyResolved_WithSameTenantId_ShouldBeIdempotent()
    {
        var context = new TenantContext();
        var tenantId = Guid.NewGuid();

        context.SetTenant(tenantId, "store-1");
        context.SetTenant(tenantId, "store-1");

        context.IsResolved.Should().BeTrue();
        context.TenantId.Should().Be(tenantId);
    }

    [Fact]
    public void SetUnresolved_ShouldResetState()
    {
        var context = new TenantContext();
        context.SetTenant(Guid.NewGuid(), "store-1");

        context.SetUnresolved();

        context.IsResolved.Should().BeFalse();
        context.TenantId.Should().BeNull();
        context.TenantSlug.Should().BeNull();
    }
}
