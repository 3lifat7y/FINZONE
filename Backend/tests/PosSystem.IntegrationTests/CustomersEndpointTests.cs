using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using PosSystem.Api.Controllers;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Application.Features.Customers.Commands.CreateCustomer;
using PosSystem.Application.Features.Customers.DTOs;
using Xunit;

namespace PosSystem.IntegrationTests;

public class CustomersEndpointTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;

    public CustomersEndpointTests(CustomWebApplicationFactory factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task GetCustomers_WithoutToken_ShouldReturn_401Unauthorized()
    {
        var response = await _client.GetAsync("/api/v1/customers");
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task CreateCustomer_WithValidData_ShouldReturn_201Created()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var customerPhone = $"010{Random.Shared.Next(10000000, 99999999)}";
        var customerName = $"Customer_{Guid.NewGuid():N}"[..18];

        var command = new CreateCustomerCommand(customerName, customerPhone, 100m);
        var request = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/customers", token, command);

        var response = await _client.SendAsync(request);

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var created = await response.Content.ReadFromJsonAsync<CustomerDto>();
        created.Should().NotBeNull();
        created!.Id.Should().BeGreaterThan(0);
        created.Name.Should().Be(customerName);
        created.PhoneNumber.Should().Be(customerPhone);
        created.OutstandingBalance.Should().Be(100m);
    }

    [Fact]
    public async Task CreateCustomer_WithDuplicatePhone_ShouldReturn_409Conflict()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var duplicatePhone = $"011{Random.Shared.Next(10000000, 99999999)}";

        // 1. Create first customer
        var cmd1 = new CreateCustomerCommand("Client Alpha", duplicatePhone);
        var req1 = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/customers", token, cmd1);
        var res1 = await _client.SendAsync(req1);
        res1.StatusCode.Should().Be(HttpStatusCode.Created);

        // 2. Attempt creating another customer with identical phone
        var cmd2 = new CreateCustomerCommand("Client Beta", duplicatePhone);
        var req2 = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/customers", token, cmd2);
        var res2 = await _client.SendAsync(req2);

        res2.StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task UpdateCustomer_WithValidData_ShouldReturn_200OK()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var origPhone = $"012{Random.Shared.Next(10000000, 99999999)}";
        var createCmd = new CreateCustomerCommand("Initial Name", origPhone);
        var createReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/customers", token, createCmd);
        var createRes = await _client.SendAsync(createReq);
        var created = await createRes.Content.ReadFromJsonAsync<CustomerDto>();

        var newPhone = $"015{Random.Shared.Next(10000000, 99999999)}";
        var updateReq = new UpdateCustomerRequest("Updated Name", newPhone);
        var req = CreateAuthorizedRequest(HttpMethod.Put, $"/api/v1/customers/{created!.Id}", token, updateReq);
        var res = await _client.SendAsync(req);

        res.StatusCode.Should().Be(HttpStatusCode.OK);
        var updated = await res.Content.ReadFromJsonAsync<CustomerDto>();
        updated!.Name.Should().Be("Updated Name");
        updated.PhoneNumber.Should().Be(newPhone);
    }

    [Fact]
    public async Task UpdateCustomer_WithDuplicatePhone_ShouldReturn_409Conflict()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var phoneA = $"011{Random.Shared.Next(10000000, 99999999)}";
        var phoneB = $"012{Random.Shared.Next(10000000, 99999999)}";

        // Customer A
        var reqA = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/customers", token, new CreateCustomerCommand("Customer A", phoneA));
        var resA = await _client.SendAsync(reqA);
        resA.StatusCode.Should().Be(HttpStatusCode.Created);

        // Customer B
        var reqB = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/customers", token, new CreateCustomerCommand("Customer B", phoneB));
        var resB = await _client.SendAsync(reqB);
        var createdB = await resB.Content.ReadFromJsonAsync<CustomerDto>();

        // Update Customer B to have phoneA -> should 409
        var updateReq = CreateAuthorizedRequest(HttpMethod.Put, $"/api/v1/customers/{createdB!.Id}", token, new UpdateCustomerRequest("Customer B", phoneA));
        var updateRes = await _client.SendAsync(updateReq);

        updateRes.StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task DeleteCustomer_ShouldSoftDelete_AndExcludeFromLookups()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var phone = $"010{Random.Shared.Next(10000000, 99999999)}";
        var name = $"ToDelete_{Guid.NewGuid():N}"[..18];

        var createReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/customers", token, new CreateCustomerCommand(name, phone));
        var createRes = await _client.SendAsync(createReq);
        var created = await createRes.Content.ReadFromJsonAsync<CustomerDto>();

        // Verify in lookup
        var lookupReq = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/customers/lookup?query={phone}", token);
        var lookupRes = await _client.SendAsync(lookupReq);
        var lookups = await lookupRes.Content.ReadFromJsonAsync<List<CustomerLookupDto>>();
        lookups.Should().Contain(c => c.Id == created!.Id);

        // Delete
        var delReq = CreateAuthorizedRequest(HttpMethod.Delete, $"/api/v1/customers/{created!.Id}", token);
        var delRes = await _client.SendAsync(delReq);
        delRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // Verify 404 on GetById
        var getReq = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/customers/{created.Id}", token);
        var getRes = await _client.SendAsync(getReq);
        getRes.StatusCode.Should().Be(HttpStatusCode.NotFound);

        // Verify lookup excludes deleted customer
        var lookupReqAfter = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/customers/lookup?query={phone}", token);
        var lookupResAfter = await _client.SendAsync(lookupReqAfter);
        var lookupsAfter = await lookupResAfter.Content.ReadFromJsonAsync<List<CustomerLookupDto>>();
        lookupsAfter.Should().NotContain(c => c.Id == created.Id);
    }

    [Fact]
    public async Task AdjustCustomerBalance_WithValidReason_ShouldUpdateBalanceAndRecordAudit()
    {
        // Decision 08 verification: manual balance adjustment updates balance and preserves audit trail
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var phone = $"010{Random.Shared.Next(10000000, 99999999)}";
        var createReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/customers", token, new CreateCustomerCommand("Balance Test", phone, 100m));
        var createRes = await _client.SendAsync(createReq);
        var created = await createRes.Content.ReadFromJsonAsync<CustomerDto>();

        // 1. Positive adjustment (+50)
        var adjReq1 = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/customers/{created!.Id}/balance-adjustment", token,
            new AdjustCustomerBalanceRequest(50m, "Manual credit due to loyalty voucher"));
        var adjRes1 = await _client.SendAsync(adjReq1);
        adjRes1.StatusCode.Should().Be(HttpStatusCode.OK);
        var adj1 = await adjRes1.Content.ReadFromJsonAsync<CustomerBalanceAdjustmentDto>();
        adj1.Should().NotBeNull();
        adj1!.BalanceBefore.Should().Be(100m);
        adj1.AdjustmentAmount.Should().Be(50m);
        adj1.BalanceAfter.Should().Be(150m);
        adj1.Reason.Should().Be("Manual credit due to loyalty voucher");

        // 2. Negative adjustment (-70)
        var adjReq2 = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/customers/{created.Id}/balance-adjustment", token,
            new AdjustCustomerBalanceRequest(-70m, "Manual debt settlement in cash"));
        var adjRes2 = await _client.SendAsync(adjReq2);
        adjRes2.StatusCode.Should().Be(HttpStatusCode.OK);
        var adj2 = await adjRes2.Content.ReadFromJsonAsync<CustomerBalanceAdjustmentDto>();
        adj2!.BalanceBefore.Should().Be(150m);
        adj2.AdjustmentAmount.Should().Be(-70m);
        adj2.BalanceAfter.Should().Be(80m);

        // Verify updated customer balance
        var getReq = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/customers/{created.Id}", token);
        var getRes = await _client.SendAsync(getReq);
        var customer = await getRes.Content.ReadFromJsonAsync<CustomerDto>();
        customer!.OutstandingBalance.Should().Be(80m);

        // Verify history contains both records
        var histReq = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/customers/{created.Id}/balance-history", token);
        var histRes = await _client.SendAsync(histReq);
        histRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var history = await histRes.Content.ReadFromJsonAsync<List<CustomerBalanceAdjustmentDto>>();
        history.Should().HaveCount(3); // Initial balance entry + 2 adjustments
    }

    [Fact]
    public async Task AdjustCustomerBalance_WithoutReason_ShouldReturn_400BadRequest()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var phone = $"010{Random.Shared.Next(10000000, 99999999)}";
        var createReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/customers", token, new CreateCustomerCommand("No Reason Test", phone));
        var createRes = await _client.SendAsync(createReq);
        var created = await createRes.Content.ReadFromJsonAsync<CustomerDto>();

        var adjReq = CreateAuthorizedRequest(HttpMethod.Post, $"/api/v1/customers/{created!.Id}/balance-adjustment", token,
            new AdjustCustomerBalanceRequest(50m, ""));
        var adjRes = await _client.SendAsync(adjReq);

        adjRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task LookupCustomers_ShouldReturnAutocompleteMatchingRecords()
    {
        var token = await AuthenticateAsync("admin", "Admin@123456");
        var uniqueSuffix = Random.Shared.Next(100000, 999999).ToString();
        var phone = $"011{uniqueSuffix}";
        var name = $"SearchTarget_{uniqueSuffix}";

        var createReq = CreateAuthorizedRequest(HttpMethod.Post, "/api/v1/customers", token, new CreateCustomerCommand(name, phone, 25m));
        await _client.SendAsync(createReq);

        // Lookup by partial phone
        var req = CreateAuthorizedRequest(HttpMethod.Get, $"/api/v1/customers/lookup?query={uniqueSuffix}", token);
        var res = await _client.SendAsync(req);
        res.StatusCode.Should().Be(HttpStatusCode.OK);

        var lookups = await res.Content.ReadFromJsonAsync<List<CustomerLookupDto>>();
        lookups.Should().NotBeNull();
        lookups.Should().Contain(c => c.Name == name && c.PhoneNumber == phone && c.OutstandingBalance == 25m);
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
