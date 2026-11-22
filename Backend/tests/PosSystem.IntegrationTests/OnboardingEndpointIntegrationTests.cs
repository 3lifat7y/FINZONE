using System.Net;
using System.Net.Http.Json;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Onboarding.Commands.RegisterTenant;
using PosSystem.Application.Features.Onboarding.Models;
using Xunit;

namespace PosSystem.IntegrationTests;

public class OnboardingEndpointIntegrationTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;

    public OnboardingEndpointIntegrationTests(CustomWebApplicationFactory factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task GetServices_ReturnsFourServices_WithPosActive()
    {
        // Act
        var response = await _client.GetAsync("/api/onboarding/services");

        // Assert
        response.EnsureSuccessStatusCode();
        var services = await response.Content.ReadFromJsonAsync<List<ServiceCatalogDto>>();
        Assert.NotNull(services);
        Assert.Equal(4, services.Count);

        var pos = services.FirstOrDefault(s => s.Code == "POS");
        Assert.NotNull(pos);
        Assert.True(pos.IsAvailable);
        Assert.Equal("Active", pos.StatusBadge);

        var ecommerce = services.FirstOrDefault(s => s.Code == "ECOMMERCE");
        Assert.NotNull(ecommerce);
        Assert.False(ecommerce.IsAvailable);
        Assert.Equal("ComingSoon", ecommerce.StatusBadge);
    }

    [Fact]
    public async Task GetIndustries_ReturnsSeededIndustries_WithSubtypesAndCapabilities()
    {
        // Act
        var response = await _client.GetAsync("/api/onboarding/industries");

        // Assert
        response.EnsureSuccessStatusCode();
        var industries = await response.Content.ReadFromJsonAsync<List<IndustryDto>>();
        Assert.NotNull(industries);
        Assert.NotEmpty(industries);

        var foodRetail = industries.FirstOrDefault(i => i.Code == "RETAIL_FOOD");
        Assert.NotNull(foodRetail);
        Assert.Equal("Food & Beverage Retail", foodRetail.Name);
        Assert.NotEmpty(foodRetail.Subtypes);

        var supermarket = foodRetail.Subtypes.FirstOrDefault(s => s.Code == "FOOD_SUPERMARKET");
        Assert.NotNull(supermarket);
        Assert.Contains("ExpiryTracking", supermarket.DefaultCapabilities);
    }

    [Fact]
    public async Task GetPlans_ReturnsStandardPlans_ForTrialRegistration()
    {
        // Act
        var response = await _client.GetAsync("/api/onboarding/plans");

        // Assert
        response.EnsureSuccessStatusCode();
        var plans = await response.Content.ReadFromJsonAsync<List<OnboardingPlanDto>>();
        Assert.NotNull(plans);
        Assert.True(plans.Count >= 3);

        var proPlan = plans.FirstOrDefault(p => p.Code == "Professional");
        Assert.NotNull(proPlan);
        Assert.True(proPlan.IsRecommended);
        Assert.Equal(14, proPlan.TrialDays);
    }

    [Fact]
    public async Task EndToEnd_RegistrationWorkflow_ExecutesSuccessfully_WithoutOtp()
    {
        // 1. Direct registration without OTP requirement
        var phone = "0100" + Random.Shared.Next(1000000, 9999999).ToString();
        var command = new RegisterTenantCommand
        {
            ServiceCode = "POS",
            IndustryCode = "RETAIL_FOOD",
            BusinessSubtypeCode = "FOOD_SUPERMARKET",
            SelectedCapabilities = ["ExpiryTracking", "BarcodeScanning"],
            PlanCode = "Professional",
            FullName = "أحمد التاجر",
            PhoneNumber = phone,
            Password = "Password@2026!",
            StoreName = "سوبرماركت البركة والتيسير",
            Currency = "EGP",
            Timezone = "Africa/Cairo",
            PersonalPin = "4060",
            ConfirmPersonalPin = "4060"
        };

        var registerResponse = await _client.PostAsJsonAsync("/api/onboarding/register", command);
        var responseBody = await registerResponse.Content.ReadAsStringAsync();
        Assert.True(registerResponse.StatusCode == HttpStatusCode.Created, $"Register failed with {registerResponse.StatusCode}: {responseBody}");

        var result = await registerResponse.Content.ReadFromJsonAsync<TenantProvisioningResultDto>();
        Assert.NotNull(result);
        Assert.NotEmpty(result.Token);
        Assert.NotEmpty(result.RefreshToken);
        Assert.NotEqual(Guid.Empty, result.TenantId);
        Assert.NotEmpty(result.TenantSlug);
        Assert.Equal("سوبرماركت البركة والتيسير", result.TenantName);
        Assert.Equal("TenantOwner", result.Role);
        Assert.NotEmpty(result.AvailableStores);
    }

    [Fact]
    public async Task Register_DuplicatePhone_ReturnsBadRequest_PhoneAlreadyRegistered()
    {
        var phone = "0102" + Random.Shared.Next(1000000, 9999999).ToString();
        var command = new RegisterTenantCommand
        {
            ServiceCode = "POS",
            IndustryCode = "RETAIL_FOOD",
            BusinessSubtypeCode = "FOOD_SUPERMARKET",
            SelectedCapabilities = ["ExpiryTracking"],
            PlanCode = "Starter",
            FullName = "تاجر أول",
            PhoneNumber = phone,
            Password = "Password@2026!",
            StoreName = "المتجر الأول",
            Currency = "EGP",
            Timezone = "Africa/Cairo",
            PersonalPin = "4060",
            ConfirmPersonalPin = "4060"
        };

        // First registration succeeds
        var firstResponse = await _client.PostAsJsonAsync("/api/onboarding/register", command);
        Assert.Equal(HttpStatusCode.Created, firstResponse.StatusCode);

        // Second registration with the same phone must be rejected
        var duplicateCommand = command with { StoreName = "متجر متكرر" };
        var duplicateResponse = await _client.PostAsJsonAsync("/api/onboarding/register", duplicateCommand);
        Assert.Equal(HttpStatusCode.BadRequest, duplicateResponse.StatusCode);

        var problem = await duplicateResponse.Content.ReadFromJsonAsync<Microsoft.AspNetCore.Mvc.ProblemDetails>();
        Assert.NotNull(problem);
        Assert.Equal("PHONE_ALREADY_REGISTERED", problem.Extensions["code"]?.ToString());
        Assert.Contains("رقم الهاتف مسجل بالفعل", problem.Detail);
    }

    [Theory]
    [InlineData("0000")]
    [InlineData("1111")]
    [InlineData("1234")]
    [InlineData("9999")]
    public async Task Register_WithAnyFourDigitPin_IncludingRepeatedAndSequential_Succeeds(string pin)
    {
        var phone = "0103" + Random.Shared.Next(1000000, 9999999).ToString();
        var command = new RegisterTenantCommand
        {
            ServiceCode = "POS",
            IndustryCode = "RETAIL_FOOD",
            BusinessSubtypeCode = "FOOD_SUPERMARKET",
            SelectedCapabilities = ["BarcodeScanning"],
            PlanCode = "Starter",
            FullName = "تاجر PIN " + pin,
            PhoneNumber = phone,
            Password = "Password@2026!",
            StoreName = "متجر " + pin,
            Currency = "EGP",
            Timezone = "Africa/Cairo",
            PersonalPin = pin,
            ConfirmPersonalPin = pin
        };

        var response = await _client.PostAsJsonAsync("/api/onboarding/register", command);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var result = await response.Content.ReadFromJsonAsync<TenantProvisioningResultDto>();
        Assert.NotNull(result);
        Assert.NotEmpty(result.Token);
    }
}
