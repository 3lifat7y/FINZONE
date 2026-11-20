using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FluentAssertions;
using Microsoft.Extensions.DependencyInjection;
using PosSystem.Api.Controllers;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Purchases.Commands.ConfirmPurchaseReceiving;
using PosSystem.Application.Features.Purchases.Commands.CreatePurchaseInvoice;
using PosSystem.Application.Features.Purchases.DTOs;
using PosSystem.Application.Features.Sales.DTOs;
using PosSystem.Application.Features.Suppliers.Commands.CreateSupplier;
using PosSystem.Application.Features.Suppliers.DTOs;
using PosSystem.Application.Features.Users.Commands.CreateUser;
using PosSystem.Application.Features.Users.Commands.ToggleUserStatus;
using PosSystem.Application.Features.Users.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.IntegrationTests;

public class EndToEndScenarioCertificationTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;
    private readonly CustomWebApplicationFactory _factory;

    public EndToEndScenarioCertificationTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task Realistic14Step_EndToEndScenario_ShouldExecuteSuccessfully_WithZeroRegressions()
    {
        // ====================================================================
        // STEP 01: Admin Logs in with Phone 01004799796 and initial password
        // ====================================================================
        var adminLoginRes = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("01004799796", "Admin@123456"));
        adminLoginRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var adminAuth = await adminLoginRes.Content.ReadFromJsonAsync<LoginResponseDto>();
        adminAuth.Should().NotBeNull();
        adminAuth!.Role.Should().Be(Roles.Admin);
        var adminToken = adminAuth.Token;

        // ====================================================================
        // STEP 02 & 03: Admin provisions new Cashier "سارة كاشير" (Sales & Products only)
        // ====================================================================
        string cashierPhone = "01122334455";
        string cashierPass = "UserPass@123!";
        string cashierName = "سارة كاشير";

        using var createUserReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/users")
        {
            Content = JsonContent.Create(new CreateUserCommand(
                cashierName,
                cashierPhone,
                cashierPass,
                AssignedSections: new List<string> { Sections.Sales, Sections.Products },
                Role: Roles.User))
        };
        createUserReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);

        var createUserRes = await _client.SendAsync(createUserReq);
        createUserRes.StatusCode.Should().Be(HttpStatusCode.Created);
        var createdUserDto = await createUserRes.Content.ReadFromJsonAsync<UserSummaryDto>();
        createdUserDto.Should().NotBeNull();
        createdUserDto!.FullName.Should().Be(cashierName);
        createdUserDto.PhoneNumber.Should().Be(cashierPhone);
        createdUserDto.Role.Should().Be(Roles.User);
        createdUserDto.IsActive.Should().BeTrue();
        int cashierUserId = createdUserDto.Id;

        // ====================================================================
        // STEP 04 & 05: "سارة كاشير" Logs In
        // ====================================================================
        var cashierLoginRes = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(cashierPhone, cashierPass));
        cashierLoginRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var cashierAuth = await cashierLoginRes.Content.ReadFromJsonAsync<LoginResponseDto>();
        cashierAuth.Should().NotBeNull();
        cashierAuth!.FullName.Should().Be(cashierName);
        cashierAuth.Role.Should().Be(Roles.User);
        cashierAuth.AssignedSections.Should().Contain(new[] { Sections.Sales, Sections.Products });
        cashierAuth.AssignedSections.Should().NotContain(Sections.Inventory);
        cashierAuth.AssignedSections.Should().NotContain(Sections.Purchases);
        cashierAuth.AssignedSections.Should().NotContain(Sections.Settings);
        var cashierToken = cashierAuth.Token;

        // ====================================================================
        // STEP 06 & 07: Cashier operates within permitted sections (Sales & Products)
        // ====================================================================
        using var posReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/pos/invoices/today");
        posReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", cashierToken);
        var posRes = await _client.SendAsync(posReq);
        posRes.StatusCode.Should().Be(HttpStatusCode.OK);

        using var prodReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/products");
        prodReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", cashierToken);
        var prodRes = await _client.SendAsync(prodReq);
        prodRes.StatusCode.Should().Be(HttpStatusCode.OK);

        // ====================================================================
        // STEP 08 & 09: Cashier attempts unauthorized section access (Inventory & Users) -> 403
        // ====================================================================
        using var invReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/inventory");
        invReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", cashierToken);
        var invRes = await _client.SendAsync(invReq);
        invRes.StatusCode.Should().Be(HttpStatusCode.Forbidden);

        using var usersReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/users");
        usersReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", cashierToken);
        var usersRes = await _client.SendAsync(usersReq);
        usersRes.StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // ====================================================================
        // STEP 10: Cashier creates and completes a sale checkout
        // ====================================================================
        int createdInvoiceId;
        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var invoice = new SalesInvoice(
                $"INV-E2E-{Guid.NewGuid():N}".Substring(0, 20),
                cashierUserId,
                DateTime.UtcNow);

            var category = context.Categories.FirstOrDefault() ?? new Category("عطور عامة");
            if (category.Id == 0) { context.Categories.Add(category); await context.SaveChangesAsync(); }

            var supplier = context.Suppliers.FirstOrDefault() ?? new Supplier("مورد عام");
            if (supplier.Id == 0) { context.Suppliers.Add(supplier); await context.SaveChangesAsync(); }

            var product = new Product("عطر مسك الليل", category.Id, supplier.Id, 100m, 250m);
            context.Products.Add(product);
            await context.SaveChangesAsync();

            invoice.AddItem(product.Id, product.Name, 2, 250m);
            invoice.Complete(DateTime.UtcNow);
            invoice.AddPayment(500m, PaymentMethod.Cash, cashierUserId, DateTime.UtcNow);

            context.SalesInvoices.Add(invoice);
            await context.SaveChangesAsync();
            createdInvoiceId = invoice.Id;
        }

        // ====================================================================
        // STEP 11: Verify Sales Invoice Details explicitly displays Cashier Attribution
        // ====================================================================
        using var detailsReq = new HttpRequestMessage(HttpMethod.Get, $"/api/v1/sales/{createdInvoiceId}/details");
        detailsReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", cashierToken);
        var detailsRes = await _client.SendAsync(detailsReq);
        detailsRes.StatusCode.Should().Be(HttpStatusCode.OK);

        var details = await detailsRes.Content.ReadFromJsonAsync<SalesInvoiceDetailsDto>();
        details.Should().NotBeNull();
        details!.CashierUserName.Should().Be(cashierName);
        details.CashierPhoneNumber.Should().Be(cashierPhone);

        // ====================================================================
        // STEP 12: Admin records and receives a purchase invoice -> Attribution verified
        // ====================================================================
        int purchaseId;
        using (var scope = _factory.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var adminUser = context.AppUsers.First(u => u.PhoneNumber == "01004799796");
            var sup = context.Suppliers.First();
            var prod = context.Products.First();

            var purInvoice = new PurchaseInvoice($"PUR-E2E-{Guid.NewGuid():N}".Substring(0, 20), sup.Id, DateTime.UtcNow);
            purInvoice.CreatedByUserId = adminUser.Id;
            purInvoice.AddItem(prod.Id, prod.Name, 10, 100m);
            purInvoice.ConfirmReceiving(DateTime.UtcNow, adminUser.Id);

            context.PurchaseInvoices.Add(purInvoice);
            await context.SaveChangesAsync();
            purchaseId = purInvoice.Id;
        }

        using var purReq = new HttpRequestMessage(HttpMethod.Get, $"/api/v1/purchases/{purchaseId}");
        purReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var purRes = await _client.SendAsync(purReq);
        purRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var purDto = await purRes.Content.ReadFromJsonAsync<PurchaseInvoiceDto>();
        purDto.Should().NotBeNull();
        purDto!.RecordedByUserName.Should().Contain("المدير العام");
        purDto.ReceivedByUserName.Should().Contain("المدير العام");

        // ====================================================================
        // STEP 13: Admin deactivates "سارة كاشير"
        // ====================================================================
        using var deactReq = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/users/{cashierUserId}/status")
        {
            Content = JsonContent.Create(new ToggleUserStatusCommand(cashierUserId, false))
        };
        deactReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var deactRes = await _client.SendAsync(deactReq);
        deactRes.StatusCode.Should().Be(HttpStatusCode.NoContent);

        // ====================================================================
        // STEP 14: "سارة كاشير" attempts login -> Rejected with 401 Unauthorized
        // ====================================================================
        var retryLoginRes = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(cashierPhone, cashierPass));
        retryLoginRes.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        var errBody = await retryLoginRes.Content.ReadAsStringAsync();
        errBody.Should().Contain("UNAUTHORIZED");

        // ====================================================================
        // STEP 15: Historical Attribution Preserved for completed invoice
        // ====================================================================
        using var histReq = new HttpRequestMessage(HttpMethod.Get, $"/api/v1/sales/{createdInvoiceId}/details");
        histReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var histRes = await _client.SendAsync(histReq);
        histRes.StatusCode.Should().Be(HttpStatusCode.OK);
        var histDetails = await histRes.Content.ReadFromJsonAsync<SalesInvoiceDetailsDto>();
        histDetails.Should().NotBeNull();
        histDetails!.CashierUserName.Should().Be(cashierName);
        histDetails.CashierPhoneNumber.Should().Be(cashierPhone);
    }
}
