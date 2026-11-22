using System.Net;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace PosSystem.IntegrationTests;

public class SwaggerAndProductionEnvironmentTests
{
    [Fact]
    public async Task DevelopmentSwagger_UiAndJson_MustBeAccessible()
    {
        using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.UseEnvironment("Development");
                builder.UseSetting("DatabaseProvider", "InMemory");
                builder.UseSetting("DatabaseName", "DevSwaggerTestDb_" + Guid.NewGuid());
            });

        using var client = factory.CreateClient();

        // 1. Verify Swagger UI
        var uiResponse = await client.GetAsync("/swagger/index.html");
        uiResponse.StatusCode.Should().Be(HttpStatusCode.OK, "Swagger UI must be accessible in Development");
        var uiHtml = await uiResponse.Content.ReadAsStringAsync();
        uiHtml.Should().Contain("swagger-ui");

        // 2. Verify Swagger OpenAPI JSON
        var jsonResponse = await client.GetAsync("/swagger/v1/swagger.json");
        jsonResponse.StatusCode.Should().Be(HttpStatusCode.OK, "Swagger JSON must be accessible in Development");
        var jsonContent = await jsonResponse.Content.ReadAsStringAsync();
        (jsonContent.Contains("MONO POS API") || jsonContent.Contains("FINZONE POS API")).Should().BeTrue();
    }

    [Fact]
    public async Task ProductionSwagger_UiAndJson_MustBeDisabled_Returns404()
    {
        using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.UseEnvironment("Production");
                builder.UseSetting("DatabaseProvider", "InMemory");
                builder.UseSetting("DatabaseName", "ProdSwaggerTestDb_" + Guid.NewGuid());
                builder.UseSetting("ConnectionStrings:DefaultConnection", "Server=localhost;Database=Test;Trusted_Connection=True;");
                builder.UseSetting("Jwt:SecretKey", "Production_Strong_Secret_Key_At_Least_32_Characters_2026!");
                builder.UseSetting("ADMIN_PHONE_NUMBER", "01004799796");
                builder.UseSetting("ADMIN_PASSWORD", "123456");
            });

        using var client = factory.CreateClient();

        // 1. Verify Swagger UI is disabled (404)
        var uiResponse = await client.GetAsync("/swagger/index.html");
        uiResponse.StatusCode.Should().Be(HttpStatusCode.NotFound, "Swagger UI must be disabled in Production");

        // 2. Verify Swagger JSON is disabled (404)
        var jsonResponse = await client.GetAsync("/swagger/v1/swagger.json");
        jsonResponse.StatusCode.Should().Be(HttpStatusCode.NotFound, "Swagger OpenAPI JSON must be disabled in Production");
    }

    [Fact]
    public void ProductionStartup_WhenMissingConnectionString_MustFail()
    {
        using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.UseEnvironment("Production");
                builder.UseSetting("DatabaseProvider", "InMemory");
                // Omitting ConnectionStrings:DefaultConnection
                builder.UseSetting("Jwt:SecretKey", "Production_Strong_Secret_Key_At_Least_32_Characters_2026!");
                builder.UseSetting("ADMIN_PHONE_NUMBER", "01004799796");
                builder.UseSetting("ADMIN_PASSWORD", "123456");
            });

        var act = () => factory.CreateClient();

        act.Should().Throw<InvalidOperationException>()
            .WithMessage("*ConnectionStrings__DefaultConnection*");
    }

    [Fact]
    public void ProductionStartup_WhenMissingOrWeakJwtSecret_MustFail()
    {
        using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.UseEnvironment("Production");
                builder.UseSetting("DatabaseProvider", "InMemory");
                builder.UseSetting("ConnectionStrings:DefaultConnection", "Server=localhost;Database=Test;Trusted_Connection=True;");
                builder.UseSetting("Jwt:SecretKey", "short_weak_key");
                builder.UseSetting("ADMIN_PHONE_NUMBER", "01004799796");
                builder.UseSetting("ADMIN_PASSWORD", "123456");
            });

        var act = () => factory.CreateClient();

        act.Should().Throw<InvalidOperationException>()
            .WithMessage("*Jwt__SecretKey*");
    }

    [Fact]
    public void ProductionStartup_WhenMissingAdminPhoneNumber_MustFail()
    {
        using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.UseEnvironment("Production");
                builder.UseSetting("DatabaseProvider", "InMemory");
                builder.UseSetting("ConnectionStrings:DefaultConnection", "Server=localhost;Database=Test;Trusted_Connection=True;");
                builder.UseSetting("Jwt:SecretKey", "Production_Strong_Secret_Key_At_Least_32_Characters_2026!");
                // Omitting ADMIN_PHONE_NUMBER
                builder.UseSetting("ADMIN_PASSWORD", "123456");
            });

        var act = () => factory.CreateClient();

        act.Should().Throw<InvalidOperationException>()
            .WithMessage("*ADMIN_PHONE_NUMBER*");
    }

    [Fact]
    public void ProductionStartup_WhenMissingAdminPassword_MustFail()
    {
        using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.UseEnvironment("Production");
                builder.UseSetting("DatabaseProvider", "InMemory");
                builder.UseSetting("ConnectionStrings:DefaultConnection", "Server=localhost;Database=Test;Trusted_Connection=True;");
                builder.UseSetting("Jwt:SecretKey", "Production_Strong_Secret_Key_At_Least_32_Characters_2026!");
                builder.UseSetting("ADMIN_PHONE_NUMBER", "01004799796");
                // Omitting ADMIN_PASSWORD
            });

        var act = () => factory.CreateClient();

        act.Should().Throw<InvalidOperationException>()
            .WithMessage("*ADMIN_PASSWORD*");
    }

    [Fact]
    public async Task ProductionStartup_WithHostingVariables_MustSucceedAndServeHealth()
    {
        using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.UseEnvironment("Production");
                builder.UseSetting("DatabaseProvider", "InMemory");
                builder.UseSetting("DatabaseName", "ProdMinimalTestDb_" + Guid.NewGuid());
                // The exact 4 hosting variables:
                builder.UseSetting("ConnectionStrings:DefaultConnection", "Server=localhost;Database=Test;Trusted_Connection=True;");
                builder.UseSetting("Jwt:SecretKey", "Production_Strong_Secret_Key_At_Least_32_Characters_2026!");
                builder.UseSetting("ADMIN_PHONE_NUMBER", "01004799796");
                builder.UseSetting("ADMIN_PASSWORD", "123456");
            });

        using var client = factory.CreateClient();

        var healthResponse = await client.GetAsync("/api/health");
        healthResponse.StatusCode.Should().Be(HttpStatusCode.OK, "Core application must start cleanly with the 4 production variables");
    }
}
