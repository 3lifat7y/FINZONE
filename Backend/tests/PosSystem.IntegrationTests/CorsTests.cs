using System.Net;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace PosSystem.IntegrationTests;

public class CorsTests : IClassFixture<CorsTestWebApplicationFactory>
{
    private readonly HttpClient _client;

    public CorsTests(CorsTestWebApplicationFactory factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task OptionsPreflight_FromAngularOrigin_ShouldReturn_CorsAllowOriginHeader()
    {
        var request = new HttpRequestMessage(HttpMethod.Options, "/api/v1/auth/login");
        request.Headers.Add("Origin", "http://localhost:4200");
        request.Headers.Add("Access-Control-Request-Method", "POST");
        request.Headers.Add("Access-Control-Request-Headers", "content-type");

        var response = await _client.SendAsync(request);

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        response.Headers.Contains("Access-Control-Allow-Origin").Should().BeTrue();
        response.Headers.GetValues("Access-Control-Allow-Origin").Should().Contain("http://localhost:4200");
        response.Headers.GetValues("Access-Control-Allow-Credentials").Should().Contain("true");
    }

    [Fact]
    public async Task PostRequest_FromAngularOrigin_ShouldReturn_CorsAllowOriginHeader()
    {
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/login")
        {
            Content = System.Net.Http.Json.JsonContent.Create(new { pin = "123456" })
        };
        request.Headers.Add("Origin", "http://localhost:4200");

        var response = await _client.SendAsync(request);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        response.Headers.Contains("Access-Control-Allow-Origin").Should().BeTrue();
        response.Headers.GetValues("Access-Control-Allow-Origin").Should().Contain("http://localhost:4200");
    }
}

public class CorsTestWebApplicationFactory : CustomWebApplicationFactory
{
    private readonly string _databaseName = "TestDb_Cors_" + Guid.NewGuid();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.UseSetting("DatabaseProvider", "InMemory");
        builder.UseSetting("DatabaseName", _databaseName);
        builder.UseSetting("Cors:AllowedOrigins:0", "http://localhost:4200");
        builder.UseSetting("Cors:AllowedOrigins:1", "https://localhost:4200");
        builder.UseSetting("Security:SystemPin", "123456");
        builder.UseEnvironment("Testing");
    }
}
