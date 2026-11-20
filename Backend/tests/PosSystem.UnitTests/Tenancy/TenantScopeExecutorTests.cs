using FluentAssertions;
using Microsoft.Extensions.DependencyInjection;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Tenancy;

public class TenantScopeExecutorTests
{
    private static IServiceProvider BuildServiceProvider()
    {
        var services = new ServiceCollection();
        services.AddScoped<ITenantContext, TenantContext>();
        services.AddScoped<ITenantScopeExecutor, TenantScopeExecutor>();
        return services.BuildServiceProvider();
    }

    [Fact]
    public async Task ExecuteAsync_ShouldSetTenantContextWithinScope()
    {
        var provider = BuildServiceProvider();
        var executor = provider.GetRequiredService<ITenantScopeExecutor>();
        var tenantId = Guid.NewGuid();

        Guid? capturedTenant = null;
        bool capturedResolved = false;

        await executor.ExecuteAsync(tenantId, async sp =>
        {
            await Task.Yield();
            var ctx = sp.GetRequiredService<ITenantContext>();
            capturedTenant = ctx.TenantId;
            capturedResolved = ctx.IsResolved;
        });

        capturedResolved.Should().BeTrue();
        capturedTenant.Should().Be(tenantId);
    }

    [Fact]
    public async Task ExecuteAsync_WithReturnValue_ShouldReturnExpectedResult()
    {
        var provider = BuildServiceProvider();
        var executor = provider.GetRequiredService<ITenantScopeExecutor>();
        var tenantId = Guid.NewGuid();

        var result = await executor.ExecuteAsync(tenantId, async sp =>
        {
            await Task.Yield();
            var ctx = sp.GetRequiredService<ITenantContext>();
            return $"Processed for {ctx.TenantId}";
        });

        result.Should().Be($"Processed for {tenantId}");
    }

    [Fact]
    public async Task ExecuteAsync_MultipleScopes_ShouldRemainStrictlyIsolated()
    {
        var provider = BuildServiceProvider();
        var executor = provider.GetRequiredService<ITenantScopeExecutor>();

        var tenantA = Guid.NewGuid();
        var tenantB = Guid.NewGuid();

        var taskA = executor.ExecuteAsync(tenantA, async sp =>
        {
            await Task.Delay(20);
            var ctx = sp.GetRequiredService<ITenantContext>();
            return ctx.TenantId;
        });

        var taskB = executor.ExecuteAsync(tenantB, async sp =>
        {
            await Task.Delay(20);
            var ctx = sp.GetRequiredService<ITenantContext>();
            return ctx.TenantId;
        });

        var results = await Task.WhenAll(taskA, taskB);

        results[0].Should().Be(tenantA);
        results[1].Should().Be(tenantB);
    }

    [Fact]
    public async Task ExecuteAsync_WithEmptyGuid_ShouldThrowArgumentException()
    {
        var provider = BuildServiceProvider();
        var executor = provider.GetRequiredService<ITenantScopeExecutor>();

        var act = async () => await executor.ExecuteAsync(Guid.Empty, _ => Task.CompletedTask);

        await act.Should().ThrowAsync<ArgumentException>()
            .WithMessage("*TenantId cannot be empty*");
    }
}
