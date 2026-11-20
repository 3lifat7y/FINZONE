using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using PosSystem.Api.Controllers;
using PosSystem.Application.Features.Auth.DTOs;
using Xunit;

namespace PosSystem.IntegrationTests;

public class PrintingEndpointTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;

    public PrintingEndpointTests(CustomWebApplicationFactory factory)
    {
        _client = factory.CreateClient();
    }

    private async Task<string> GetAdminJwtTokenAsync()
    {
        var request = new LoginRequest("123456");
        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", request);
        response.EnsureSuccessStatusCode();
        var payload = await response.Content.ReadFromJsonAsync<LoginResponseDto>();
        return payload!.Token;
    }

    [Fact]
    public async Task GetCertificate_ShouldReturn_200Ok_WithValidPemCertificate()
    {
        var response = await _client.GetAsync("/api/v1/printing/certificate");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var content = await response.Content.ReadAsStringAsync();
        content.Should().NotBeNullOrWhiteSpace();
        content.Should().Contain("-----BEGIN CERTIFICATE-----");
        content.Should().Contain("-----END CERTIFICATE-----");
    }

    [Fact]
    public async Task SignMessage_WithoutToken_ShouldReturn_401Unauthorized()
    {
        var request = new QzSignRequest("{\"test\": \"payload\"}");

        var response = await _client.PostAsJsonAsync("/api/v1/printing/sign", request);

        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task SignMessage_WithValidTokenAndPayload_ShouldReturn_200Ok_WithValidBase64Signature()
    {
        var token = await GetAdminJwtTokenAsync();
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var request = new QzSignRequest("test-data-to-sign-for-qz-tray");

        var response = await _client.PostAsJsonAsync("/api/v1/printing/sign", request);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var result = await response.Content.ReadFromJsonAsync<QzSignResponse>();
        result.Should().NotBeNull();
        result!.Signature.Should().NotBeNullOrWhiteSpace();

        // Must be valid base64
        var signatureBytes = Convert.FromBase64String(result.Signature);
        signatureBytes.Should().NotBeEmpty();
        signatureBytes.Length.Should().Be(256); // RSA-2048 produces 256-byte signatures
    }

    [Fact]
    public async Task SignMessage_WithEmptyPayload_ShouldReturn_400BadRequest()
    {
        var token = await GetAdminJwtTokenAsync();
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var request = new QzSignRequest(string.Empty);

        var response = await _client.PostAsJsonAsync("/api/v1/printing/sign", request);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }
}
