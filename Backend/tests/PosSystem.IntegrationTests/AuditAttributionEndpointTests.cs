using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using Microsoft.Extensions.DependencyInjection;
using PosSystem.Api.Controllers;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Application.Features.Purchases.DTOs;
using PosSystem.Application.Features.Sales.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.IntegrationTests;

public class AuditAttributionEndpointTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;
    private readonly CustomWebApplicationFactory _factory;

    public AuditAttributionEndpointTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task GetSalesInvoiceDetails_ShouldReturn_CashierAttribution()
    {
        var token = await GetAdminTokenAsync();

        int invoiceId;
        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var cashier = context.AppUsers.First(u => u.PhoneNumber == "01004799796");

            var invoice = new SalesInvoice(
                $"INV-AUDIT-{Guid.NewGuid():N}".Substring(0, 20),
                cashier.Id,
                DateTime.UtcNow);

            context.SalesInvoices.Add(invoice);
            await context.SaveChangesAsync();
            invoiceId = invoice.Id;
        }

        using var request = new HttpRequestMessage(HttpMethod.Get, $"/api/v1/sales/{invoiceId}/details");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var response = await _client.SendAsync(request);
        response.StatusCode.Should().Be(HttpStatusCode.OK);

        var details = await response.Content.ReadFromJsonAsync<SalesInvoiceDetailsDto>();
        details.Should().NotBeNull();
        details!.CashierUserName.Should().NotBeNullOrWhiteSpace();
        details.CashierPhoneNumber.Should().Be("01004799796");
    }

    [Fact]
    public async Task GetPurchaseInvoiceDetails_ShouldReturn_RecorderAndReceiverAttribution()
    {
        var token = await GetAdminTokenAsync();

        int purchaseInvoiceId;
        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var admin = context.AppUsers.First(u => u.PhoneNumber == "01004799796");

            var supplier = new Supplier($"المورد-{Guid.NewGuid():N}".Substring(0, 15));
            context.Suppliers.Add(supplier);

            var category = new Category($"تصنيف-{Guid.NewGuid():N}".Substring(0, 15));
            context.Categories.Add(category);
            await context.SaveChangesAsync();

            var product = new Product($"عطر-{Guid.NewGuid():N}".Substring(0, 15), category.Id, supplier.Id, 150m, 350m);
            context.Products.Add(product);
            await context.SaveChangesAsync();

            var purchaseInvoice = new PurchaseInvoice(
                $"PUR-AUDIT-{Guid.NewGuid():N}".Substring(0, 20),
                supplier.Id,
                DateTime.UtcNow);

            purchaseInvoice.CreatedByUserId = admin.Id;
            purchaseInvoice.AddItem(product.Id, product.Name, 10, 150m);
            purchaseInvoice.ConfirmReceiving(DateTime.UtcNow, admin.Id);

            context.PurchaseInvoices.Add(purchaseInvoice);
            await context.SaveChangesAsync();
            purchaseInvoiceId = purchaseInvoice.Id;
        }

        using var request = new HttpRequestMessage(HttpMethod.Get, $"/api/v1/purchases/{purchaseInvoiceId}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var response = await _client.SendAsync(request);
        response.StatusCode.Should().Be(HttpStatusCode.OK);

        var details = await response.Content.ReadFromJsonAsync<PurchaseInvoiceDto>();
        details.Should().NotBeNull();
        details!.RecordedByUserName.Should().NotBeNullOrWhiteSpace();
        details.ReceivedByUserId.Should().NotBeNull();
        details.ReceivedByUserName.Should().NotBeNullOrWhiteSpace();
    }

    private async Task<string> GetAdminTokenAsync()
    {
        var loginResponse = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("01004799796", "Admin@123456"));
        loginResponse.StatusCode.Should().Be(HttpStatusCode.OK);

        var result = await loginResponse.Content.ReadFromJsonAsync<LoginResponseDto>();
        return result!.Token;
    }
}
