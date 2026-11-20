using System.Net;
using System.Net.Http.Json;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using PosSystem.Api.Controllers;
using Xunit;

namespace PosSystem.IntegrationTests;

public class RateLimitingAuthEndpointTests : IClassFixture<RateLimitingAuthEndpointTests.RateLimitingWebApplicationFactory>
{
    private readonly HttpClient _client;

    public RateLimitingAuthEndpointTests(RateLimitingWebApplicationFactory factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task AuthEndpoint_RateLimiting_ShouldReturn_429TooManyRequests_WhenPermitLimitExceeded()
    {
        // Rate limit permit configured to 3 requests per minute for this test factory
        // Requests 1-3 should be processed (returning 401 for bad PIN)
        for (int i = 0; i < 3; i++)
        {
            var res = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("999999"));
            res.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        }

        // 4th request must be rejected by rate limiter with 429
        var throttledRes = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("999999"));
        throttledRes.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
    }

    public class RateLimitingWebApplicationFactory : WebApplicationFactory<Program>
    {
        private readonly string _databaseName = "TestDb_RateLimit_" + Guid.NewGuid();

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseSetting("DatabaseProvider", "InMemory");
            builder.UseSetting("DatabaseName", _databaseName);
            builder.UseSetting("RateLimiting:AuthPermitLimit", "3");
            builder.UseEnvironment("Testing");
        }
    }
}
