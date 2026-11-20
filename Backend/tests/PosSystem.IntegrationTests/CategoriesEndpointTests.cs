using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using PosSystem.Api.Controllers;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Application.Features.Categories.Commands.CreateCategory;
using PosSystem.Application.Features.Categories.DTOs;
using PosSystem.Application.Features.Common.DTOs;
using Xunit;

namespace PosSystem.IntegrationTests;

public class CategoriesEndpointTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;

    public CategoriesEndpointTests(CustomWebApplicationFactory factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task GetCategories_WithoutToken_ShouldReturn_401Unauthorized()
    {
        var response = await _client.GetAsync("/api/v1/categories");
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task CreateCategory_WithValidData_ShouldReturn_201Created()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var categoryName = $"Category_{Guid.NewGuid():N}"[..18];

        var command = new CreateCategoryCommand(categoryName, "High quality perfume line");
        var request = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/categories", token, command);

        var response = await _client.SendAsync(request);

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var created = await response.Content.ReadFromJsonAsync<CategoryDto>();
        created.Should().NotBeNull();
        created!.Id.Should().BeGreaterThan(0);
        created.Name.Should().Be(categoryName);
        created.Description.Should().Be("High quality perfume line");
    }

    [Fact]
    public async Task CreateCategory_WithDuplicateName_ShouldReturn_409Conflict()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var categoryName = $"UniqueCat_{Guid.NewGuid():N}"[..18];

        // 1. Create first time
        var command1 = new CreateCategoryCommand(categoryName, "Desc 1");
        var req1 = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/categories", token, command1);
        var res1 = await _client.SendAsync(req1);
        res1.StatusCode.Should().Be(HttpStatusCode.Created);

        // 2. Create second time with same name
        var command2 = new CreateCategoryCommand(categoryName, "Desc 2");
        var req2 = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/categories", token, command2);
        var res2 = await _client.SendAsync(req2);

        res2.StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task UpdateCategory_WithValidData_ShouldUpdateAndReturn_200OK()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var initialName = $"OrigCat_{Guid.NewGuid():N}"[..18];

        // Create
        var createCmd = new CreateCategoryCommand(initialName, "Old Desc");
        var createReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/categories", token, createCmd);
        var createRes = await _client.SendAsync(createReq);
        var created = await createRes.Content.ReadFromJsonAsync<CategoryDto>();

        // Update
        var updatedName = $"NewCat_{Guid.NewGuid():N}"[..18];
        var updateDto = new UpdateCategoryRequest(updatedName, "New Desc");
        var updateReq = CreateAuthorizedRequest(HttpMethod.Put, $"/api/v1/categories/{created!.Id}", token, updateDto);
        var updateRes = await _client.SendAsync(updateReq);

        updateRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var updated = await updateRes.Content.ReadFromJsonAsync<CategoryDto>();
        updated!.Name.Should().Be(updatedName);
        updated.Description.Should().Be("New Desc");
    }

    [Fact]
    public async Task DeleteCategory_ShouldSoftDelete_AndExcludeFromLookups()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var categoryName = $"CatToDelete_{Guid.NewGuid():N}"[..18];

        // 1. Create category
        var createCmd = new CreateCategoryCommand(categoryName);
        var createReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/categories", token, createCmd);
        var createRes = await _client.SendAsync(createReq);
        var created = await createRes.Content.ReadFromJsonAsync<CategoryDto>();

        // Verify it appears in lookup
        var lookupReqBefore = CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/categories/lookup", token);
        var lookupResBefore = await _client.SendAsync(lookupReqBefore);
        var lookupBefore = await lookupResBefore.Content.ReadFromJsonAsync<List<LookupDto>>();
        lookupBefore.Should().Contain(x => x.Id == created!.Id && x.Name == categoryName);

        // 2. Delete (soft delete)
        var deleteReq = CreateAuthorizedRequest(HttpMethod.Delete, $"/api/v1/categories/{created!.Id}", token);
        var deleteRes = await _client.SendAsync(deleteReq);
        deleteRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // 3. Verify GetById returns 404
        var getReq = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/categories/{created.Id}", token);
        var getRes = await _client.SendAsync(getReq);
        getRes.StatusCode.Should().Be(HttpStatusCode.NotFound);

        // 4. Verify lookup excludes the soft-deleted category
        var lookupReqAfter = CreateAuthorizedRequest(HttpMethod.Get, "/api/v1/categories/lookup", token);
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
