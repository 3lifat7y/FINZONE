using System.Security.Claims;
using FluentAssertions;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Abstractions;
using PosSystem.Api.Middleware;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.IntegrationTests.Tenancy;

public class TenantResolutionMiddlewareTests
{
    private readonly NullLogger<TenantResolutionMiddleware> _logger = NullLogger<TenantResolutionMiddleware>.Instance;

    [Fact]
    public async Task AuthenticatedUser_WithJwtTenantClaim_ShouldResolveTenantContext()
    {
        var tenantContext = new TenantContext();
        var expectedTenant = Guid.NewGuid();
        var nextExecuted = false;

        var middleware = new TenantResolutionMiddleware(_ =>
        {
            nextExecuted = true;
            return Task.CompletedTask;
        }, _logger);

        var context = new DefaultHttpContext();
        var identity = new ClaimsIdentity(new[]
        {
            new Claim("tenant_id", expectedTenant.ToString()),
            new Claim(ClaimTypes.NameIdentifier, "1")
        }, "Bearer");
        context.User = new ClaimsPrincipal(identity);

        await middleware.InvokeAsync(context, tenantContext);

        nextExecuted.Should().BeTrue();
        tenantContext.IsResolved.Should().BeTrue();
        tenantContext.TenantId.Should().Be(expectedTenant);
        context.Response.StatusCode.Should().Be(StatusCodes.Status200OK);
    }

    [Fact]
    public async Task AuthenticatedUser_WithConflictingHeader_ShouldReturn403Forbidden()
    {
        var tenantContext = new TenantContext();
        var jwtTenant = Guid.NewGuid();
        var headerTenant = Guid.NewGuid();
        var nextExecuted = false;

        var middleware = new TenantResolutionMiddleware(_ =>
        {
            nextExecuted = true;
            return Task.CompletedTask;
        }, _logger);

        var context = new DefaultHttpContext();
        var identity = new ClaimsIdentity(new[]
        {
            new Claim("tenant_id", jwtTenant.ToString()),
            new Claim(ClaimTypes.NameIdentifier, "1")
        }, "Bearer");
        context.User = new ClaimsPrincipal(identity);
        context.Request.Headers[TenantResolutionMiddleware.TenantIdHeaderName] = headerTenant.ToString();

        await middleware.InvokeAsync(context, tenantContext);

        nextExecuted.Should().BeFalse("Middleware pipeline must halt when spoofing is detected.");
        context.Response.StatusCode.Should().Be(StatusCodes.Status403Forbidden);
        tenantContext.IsResolved.Should().BeFalse();
    }

    [Fact]
    public async Task AuthenticatedUser_WithMatchingHeader_ShouldSucceed()
    {
        var tenantContext = new TenantContext();
        var tenantId = Guid.NewGuid();
        var nextExecuted = false;

        var middleware = new TenantResolutionMiddleware(_ =>
        {
            nextExecuted = true;
            return Task.CompletedTask;
        }, _logger);

        var context = new DefaultHttpContext();
        var identity = new ClaimsIdentity(new[]
        {
            new Claim("tenant_id", tenantId.ToString()),
            new Claim(ClaimTypes.NameIdentifier, "1")
        }, "Bearer");
        context.User = new ClaimsPrincipal(identity);
        context.Request.Headers[TenantResolutionMiddleware.TenantIdHeaderName] = tenantId.ToString();

        await middleware.InvokeAsync(context, tenantContext);

        nextExecuted.Should().BeTrue();
        context.Response.StatusCode.Should().Be(StatusCodes.Status200OK);
        tenantContext.IsResolved.Should().BeTrue();
        tenantContext.TenantId.Should().Be(tenantId);
    }

    [Fact]
    public async Task AuthenticatedUser_WithoutJwtTenantClaim_SupplyingHeader_ShouldReturn403Forbidden()
    {
        var tenantContext = new TenantContext();
        var nextExecuted = false;

        var middleware = new TenantResolutionMiddleware(_ =>
        {
            nextExecuted = true;
            return Task.CompletedTask;
        }, _logger);

        var context = new DefaultHttpContext();
        var identity = new ClaimsIdentity(new[]
        {
            new Claim(ClaimTypes.NameIdentifier, "1"),
            new Claim(ClaimTypes.Role, "Admin")
        }, "Bearer");
        context.User = new ClaimsPrincipal(identity);
        context.Request.Headers[TenantResolutionMiddleware.TenantIdHeaderName] = Guid.NewGuid().ToString();

        await middleware.InvokeAsync(context, tenantContext);

        nextExecuted.Should().BeFalse("Client cannot self-assign a tenant header without verified token claim.");
        context.Response.StatusCode.Should().Be(StatusCodes.Status403Forbidden);
        tenantContext.IsResolved.Should().BeFalse();
    }

    [Fact]
    public async Task AuthenticatedUser_WithoutJwtTenantClaim_AndNoHeader_ShouldPassAsUnresolved()
    {
        var tenantContext = new TenantContext();
        var nextExecuted = false;

        var middleware = new TenantResolutionMiddleware(_ =>
        {
            nextExecuted = true;
            return Task.CompletedTask;
        }, _logger);

        var context = new DefaultHttpContext();
        var identity = new ClaimsIdentity(new[]
        {
            new Claim(ClaimTypes.NameIdentifier, "1"),
            new Claim(ClaimTypes.Role, "Admin")
        }, "Bearer");
        context.User = new ClaimsPrincipal(identity);

        await middleware.InvokeAsync(context, tenantContext);

        nextExecuted.Should().BeTrue("Existing single-tenant users must continue functioning.");
        context.Response.StatusCode.Should().Be(StatusCodes.Status200OK);
        tenantContext.IsResolved.Should().BeFalse();
    }

    [Fact]
    public async Task AuthenticatedUser_WithConflictingTenantClaims_ShouldReturn403Forbidden()
    {
        var tenantContext = new TenantContext();
        var nextExecuted = false;

        var middleware = new TenantResolutionMiddleware(_ =>
        {
            nextExecuted = true;
            return Task.CompletedTask;
        }, _logger);

        var context = new DefaultHttpContext();
        var identity = new ClaimsIdentity(new[]
        {
            new Claim("tenant_id", Guid.NewGuid().ToString()),
            new Claim("tenant", Guid.NewGuid().ToString()), // conflicting
            new Claim(ClaimTypes.NameIdentifier, "1")
        }, "Bearer");
        context.User = new ClaimsPrincipal(identity);

        await middleware.InvokeAsync(context, tenantContext);

        nextExecuted.Should().BeFalse("Ambiguous conflicting claims must be rejected.");
        context.Response.StatusCode.Should().Be(StatusCodes.Status403Forbidden);
        tenantContext.IsResolved.Should().BeFalse();
    }

    [Fact]
    public async Task AuthenticatedUser_WithConflictingTenantClaims_AndHeader_ShouldReturn403Forbidden()
    {
        var tenantContext = new TenantContext();
        var primaryTenant = Guid.NewGuid();
        var legacyTenant = Guid.NewGuid();
        var nextExecuted = false;

        var middleware = new TenantResolutionMiddleware(_ =>
        {
            nextExecuted = true;
            return Task.CompletedTask;
        }, _logger);

        var context = new DefaultHttpContext();
        var identity = new ClaimsIdentity(new[]
        {
            new Claim("tenant_id", primaryTenant.ToString()),
            new Claim("tenant", legacyTenant.ToString()), // conflicting
            new Claim(ClaimTypes.NameIdentifier, "1")
        }, "Bearer");
        context.User = new ClaimsPrincipal(identity);
        // Header matching primary cannot rescue conflicting token claims
        context.Request.Headers[TenantResolutionMiddleware.TenantIdHeaderName] = primaryTenant.ToString();

        await middleware.InvokeAsync(context, tenantContext);

        nextExecuted.Should().BeFalse("Conflicting claims must be rejected immediately before evaluating header.");
        context.Response.StatusCode.Should().Be(StatusCodes.Status403Forbidden);
        tenantContext.IsResolved.Should().BeFalse();
    }

    [Fact]
    public async Task AuthenticatedUser_WithOnlyLegacyTenantClaim_AndNoHeader_ShouldResolveTenant()
    {
        var tenantContext = new TenantContext();
        var expectedTenant = Guid.NewGuid();
        var nextExecuted = false;

        var middleware = new TenantResolutionMiddleware(_ =>
        {
            nextExecuted = true;
            return Task.CompletedTask;
        }, _logger);

        var context = new DefaultHttpContext();
        var identity = new ClaimsIdentity(new[]
        {
            new Claim("tenant", expectedTenant.ToString()),
            new Claim(ClaimTypes.NameIdentifier, "1")
        }, "Bearer");
        context.User = new ClaimsPrincipal(identity);

        await middleware.InvokeAsync(context, tenantContext);

        nextExecuted.Should().BeTrue("Legacy tenant claim must be accepted as an identity source when canonical tenant_id is absent.");
        tenantContext.IsResolved.Should().BeTrue();
        tenantContext.TenantId.Should().Be(expectedTenant);
        context.Response.StatusCode.Should().Be(StatusCodes.Status200OK);
    }

    [Fact]
    public async Task AuthenticatedUser_WithOnlyLegacyTenantClaim_AndMatchingHeader_ShouldSucceed()
    {
        var tenantContext = new TenantContext();
        var tenantId = Guid.NewGuid();
        var nextExecuted = false;

        var middleware = new TenantResolutionMiddleware(_ =>
        {
            nextExecuted = true;
            return Task.CompletedTask;
        }, _logger);

        var context = new DefaultHttpContext();
        var identity = new ClaimsIdentity(new[]
        {
            new Claim("tenant", tenantId.ToString()),
            new Claim(ClaimTypes.NameIdentifier, "1")
        }, "Bearer");
        context.User = new ClaimsPrincipal(identity);
        context.Request.Headers[TenantResolutionMiddleware.TenantIdHeaderName] = tenantId.ToString();

        await middleware.InvokeAsync(context, tenantContext);

        nextExecuted.Should().BeTrue();
        tenantContext.IsResolved.Should().BeTrue();
        tenantContext.TenantId.Should().Be(tenantId);
        context.Response.StatusCode.Should().Be(StatusCodes.Status200OK);
    }

    [Fact]
    public async Task AuthenticatedUser_WithOnlyLegacyTenantClaim_AndConflictingHeader_ShouldReturn403Forbidden()
    {
        var tenantContext = new TenantContext();
        var legacyTenant = Guid.NewGuid();
        var headerTenant = Guid.NewGuid();
        var nextExecuted = false;

        var middleware = new TenantResolutionMiddleware(_ =>
        {
            nextExecuted = true;
            return Task.CompletedTask;
        }, _logger);

        var context = new DefaultHttpContext();
        var identity = new ClaimsIdentity(new[]
        {
            new Claim("tenant", legacyTenant.ToString()),
            new Claim(ClaimTypes.NameIdentifier, "1")
        }, "Bearer");
        context.User = new ClaimsPrincipal(identity);
        context.Request.Headers[TenantResolutionMiddleware.TenantIdHeaderName] = headerTenant.ToString();

        await middleware.InvokeAsync(context, tenantContext);

        nextExecuted.Should().BeFalse("Header spoofing against legacy claim must be rejected.");
        context.Response.StatusCode.Should().Be(StatusCodes.Status403Forbidden);
        tenantContext.IsResolved.Should().BeFalse();
    }

    [Fact]
    public async Task AuthenticatedUser_WithBothClaimsIdentical_AndNoHeader_ShouldResolveTenant()
    {
        var tenantContext = new TenantContext();
        var expectedTenant = Guid.NewGuid();
        var nextExecuted = false;

        var middleware = new TenantResolutionMiddleware(_ =>
        {
            nextExecuted = true;
            return Task.CompletedTask;
        }, _logger);

        var context = new DefaultHttpContext();
        var identity = new ClaimsIdentity(new[]
        {
            new Claim("tenant_id", expectedTenant.ToString()),
            new Claim("tenant", expectedTenant.ToString()),
            new Claim(ClaimTypes.NameIdentifier, "1")
        }, "Bearer");
        context.User = new ClaimsPrincipal(identity);

        await middleware.InvokeAsync(context, tenantContext);

        nextExecuted.Should().BeTrue("Identical claims should resolve without conflict.");
        tenantContext.IsResolved.Should().BeTrue();
        tenantContext.TenantId.Should().Be(expectedTenant);
        context.Response.StatusCode.Should().Be(StatusCodes.Status200OK);
    }

    [Fact]
    public async Task AuthenticatedUser_WithBothClaimsIdentical_AndMatchingHeader_ShouldSucceed()
    {
        var tenantContext = new TenantContext();
        var tenantId = Guid.NewGuid();
        var nextExecuted = false;

        var middleware = new TenantResolutionMiddleware(_ =>
        {
            nextExecuted = true;
            return Task.CompletedTask;
        }, _logger);

        var context = new DefaultHttpContext();
        var identity = new ClaimsIdentity(new[]
        {
            new Claim("tenant_id", tenantId.ToString()),
            new Claim("tenant", tenantId.ToString()),
            new Claim(ClaimTypes.NameIdentifier, "1")
        }, "Bearer");
        context.User = new ClaimsPrincipal(identity);
        context.Request.Headers[TenantResolutionMiddleware.TenantIdHeaderName] = tenantId.ToString();

        await middleware.InvokeAsync(context, tenantContext);

        nextExecuted.Should().BeTrue();
        tenantContext.IsResolved.Should().BeTrue();
        tenantContext.TenantId.Should().Be(tenantId);
        context.Response.StatusCode.Should().Be(StatusCodes.Status200OK);
    }

    [Fact]
    public async Task AuthenticatedUser_WithBothClaimsIdentical_AndConflictingHeader_ShouldReturn403Forbidden()
    {
        var tenantContext = new TenantContext();
        var jwtTenant = Guid.NewGuid();
        var headerTenant = Guid.NewGuid();
        var nextExecuted = false;

        var middleware = new TenantResolutionMiddleware(_ =>
        {
            nextExecuted = true;
            return Task.CompletedTask;
        }, _logger);

        var context = new DefaultHttpContext();
        var identity = new ClaimsIdentity(new[]
        {
            new Claim("tenant_id", jwtTenant.ToString()),
            new Claim("tenant", jwtTenant.ToString()),
            new Claim(ClaimTypes.NameIdentifier, "1")
        }, "Bearer");
        context.User = new ClaimsPrincipal(identity);
        context.Request.Headers[TenantResolutionMiddleware.TenantIdHeaderName] = headerTenant.ToString();

        await middleware.InvokeAsync(context, tenantContext);

        nextExecuted.Should().BeFalse("Header spoofing must be rejected even when both JWT claims are present.");
        context.Response.StatusCode.Should().Be(StatusCodes.Status403Forbidden);
        tenantContext.IsResolved.Should().BeFalse();
    }

    // --- CASE 6: Unauthenticated Requests (Scenarios C, D, E) ---

    [Fact]
    public async Task UnauthenticatedRequest_ToPublicEndpoint_WithoutHeader_ShouldPassAsUnresolved()
    {
        var tenantContext = new TenantContext();
        var nextExecuted = false;

        var middleware = new TenantResolutionMiddleware(_ =>
        {
            nextExecuted = true;
            return Task.CompletedTask;
        }, _logger);

        var context = new DefaultHttpContext();

        await middleware.InvokeAsync(context, tenantContext);

        nextExecuted.Should().BeTrue("Public endpoints must remain accessible without authentication.");
        context.Response.StatusCode.Should().Be(StatusCodes.Status200OK);
        tenantContext.IsResolved.Should().BeFalse();
        tenantContext.TenantId.Should().BeNull();
    }

    [Fact]
    public async Task UnauthenticatedRequest_ToPublicEndpoint_WithTenantHeader_ShouldPassAsUnresolved_WithoutEstablishingTenantIdentity()
    {
        var tenantContext = new TenantContext();
        var nextExecuted = false;

        var middleware = new TenantResolutionMiddleware(_ =>
        {
            nextExecuted = true;
            return Task.CompletedTask;
        }, _logger);

        var context = new DefaultHttpContext();
        context.Request.Headers[TenantResolutionMiddleware.TenantIdHeaderName] = Guid.NewGuid().ToString();

        await middleware.InvokeAsync(context, tenantContext);

        nextExecuted.Should().BeTrue("Public endpoints must remain accessible when client passes a tenant header.");
        context.Response.StatusCode.Should().Be(StatusCodes.Status200OK);
        tenantContext.IsResolved.Should().BeFalse("Client header alone must NEVER establish tenant identity for unauthenticated requests.");
        tenantContext.TenantId.Should().BeNull();
    }

    [Fact]
    public async Task UnauthenticatedRequest_ToProtectedEndpoint_ShouldPassThroughMiddleware_AndHaltAtAuthorizationWith401()
    {
        var tenantContext = new TenantContext();

        // Middleware pipeline simulation:
        // TenantResolutionMiddleware leaves context unresolved and invokes next;
        // downstream UseAuthorization middleware challenges unauthenticated requests with 401 Unauthorized.
        var middleware = new TenantResolutionMiddleware(ctx =>
        {
            ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
            return Task.CompletedTask;
        }, _logger);

        var context = new DefaultHttpContext();
        context.Request.Headers[TenantResolutionMiddleware.TenantIdHeaderName] = Guid.NewGuid().ToString();

        await middleware.InvokeAsync(context, tenantContext);

        context.Response.StatusCode.Should().Be(StatusCodes.Status401Unauthorized);
        tenantContext.IsResolved.Should().BeFalse("Header cannot bypass authorization or establish tenant context.");
        tenantContext.TenantId.Should().BeNull();
    }
}
