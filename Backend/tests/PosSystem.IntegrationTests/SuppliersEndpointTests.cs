using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using PosSystem.Api.Controllers;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Application.Features.Common.DTOs;
using PosSystem.Application.Features.Suppliers.Commands.CreateSupplier;
using PosSystem.Application.Features.Suppliers.DTOs;
using Xunit;

namespace PosSystem.IntegrationTests;

public class SuppliersEndpointTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;

    public SuppliersEndpointTests(CustomWebApplicationFactory factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task GetSuppliers_WithoutToken_ShouldReturn_401Unauthorized()
    {
        var response = await _client.GetAsync("/api/v1/suppliers");
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task CreateSupplier_WithValidData_ShouldReturn_201Created()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var supplierName = $"Ajmal_{Guid.NewGuid():N}"[..18];

        var command = new CreateSupplierCommand(supplierName, "Kareem", "0123456789", "Cairo");
        var request = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/suppliers", token, command);

        var response = await _client.SendAsync(request);

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var created = await response.Content.ReadFromJsonAsync<SupplierDto>();
        created.Should().NotBeNull();
        created!.Id.Should().BeGreaterThan(0);
        created.Name.Should().Be(supplierName);
        created.ContactPerson.Should().Be("Kareem");
    }

    [Fact]
    public async Task CreateSupplier_WithDuplicateName_ShouldReturn_409Conflict()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var supplierName = $"UniqueSupplier_{Guid.NewGuid():N}"[..20];

        // 1. Create first time
        var command1 = new CreateSupplierCommand(supplierName, "Contact1", "0100000001", "Address1");
        var req1 = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/suppliers", token, command1);
        var res1 = await _client.SendAsync(req1);
        res1.StatusCode.Should().Be(HttpStatusCode.Created);

        // 2. Create second time with same name
        var command2 = new CreateSupplierCommand(supplierName, "Contact2", "0100000002", "Address2");
        var req2 = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/suppliers", token, command2);
        var res2 = await _client.SendAsync(req2);

        res2.StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task UpdateSupplier_WithValidData_ShouldUpdateAndReturn_200OK()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var initialName = $"OrigSupplier_{Guid.NewGuid():N}"[..20];

        // Create
        var createCmd = new CreateSupplierCommand(initialName, "Old Contact", "0111111111", "Old Address");
        var createReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/suppliers", token, createCmd);
        var createRes = await _client.SendAsync(createReq);
        var created = await createRes.Content.ReadFromJsonAsync<SupplierDto>();

        // Update
        var updatedName = $"NewSupplier_{Guid.NewGuid():N}"[..20];
        var updateDto = new UpdateSupplierRequest(updatedName, "New Contact", "0222222222", "New Address");
        var updateReq = CreateAuthorizedRequest(HttpMethod.Put, $"/api/v1/suppliers/{created!.Id}", token, updateDto);
        var updateRes = await _client.SendAsync(updateReq);

        updateRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var updated = await updateRes.Content.ReadFromJsonAsync<SupplierDto>();
        updated!.Name.Should().Be(updatedName);
        updated.ContactPerson.Should().Be("New Contact");
        updated.PhoneNumber.Should().Be("0222222222");
    }

    [Fact]
    public async Task DeleteSupplier_ShouldSoftDelete_AndExcludeFromLookups()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var supplierName = $"ToDelete_{Guid.NewGuid():N}"[..18];

        // 1. Create supplier
        var createCmd = new CreateSupplierCommand(supplierName);
        var createReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/suppliers", token, createCmd);
        var createRes = await _client.SendAsync(createReq);
        var created = await createRes.Content.ReadFromJsonAsync<SupplierDto>();

        // Verify it appears in lookup
        var lookupReqBefore = CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/suppliers/lookup", token);
        var lookupResBefore = await _client.SendAsync(lookupReqBefore);
        var lookupBefore = await lookupResBefore.Content.ReadFromJsonAsync<List<LookupDto>>();
        lookupBefore.Should().Contain(x => x.Id == created!.Id && x.Name == supplierName);

        // 2. Delete (soft delete)
        var deleteReq = CreateAuthorizedRequest(HttpMethod.Delete, $"/api/v1/suppliers/{created!.Id}", token);
        var deleteRes = await _client.SendAsync(deleteReq);
        deleteRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // 3. Verify GetById returns 404
        var getReq = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/suppliers/{created.Id}", token);
        var getRes = await _client.SendAsync(getReq);
        getRes.StatusCode.Should().Be(HttpStatusCode.NotFound);

        // 4. Verify lookup excludes the soft-deleted supplier
        var lookupReqAfter = CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/suppliers/lookup", token);
        var lookupResAfter = await _client.SendAsync(lookupReqAfter);
        var lookupAfter = await lookupResAfter.Content.ReadFromJsonAsync<List<LookupDto>>();
        lookupAfter.Should().NotContain(x => x.Id == created.Id);
    }

    private static HttpRequestMessage CreateAuthorizedRequest(HttpMethod method, string uri, string token, object? content = null)
    {
        var request = new HttpRequestMessage(method, uri);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (content != null)
        {
            request.Content = JsonContent.Create(content);
        }
        return request;
    }

    private async Task<string> AuthenticateAsync(string username = "admin", string password = "Admin@123456")
    {
        var response = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("123456"));
        response.EnsureSuccessStatusCode();
        var payload = await response.Content.ReadFromJsonAsync<LoginResponseDto>();
        return payload!.Token;
    }
}
