using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using NSubstitute;
using PosSystem.Infrastructure;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.UnitTests.Services;

public class DatabaseProviderConfigurationTests
{
    [Fact]
    public void Production_WithSqlServerConnectionString_ConfiguresSqlServerProvider_AndNeverCallsSqlite()
    {
        // Arrange
        var services = new ServiceCollection();
        var envMock = Substitute.For<IHostEnvironment>();
        envMock.EnvironmentName.Returns(Environments.Production);

        var configValues = new Dictionary<string, string?>
        {
            { "ConnectionStrings:DefaultConnection", "Server=tcp:site105187.database.windows.net,1433;Database=posdb;User ID=user;Password=pass;" },
            { "Jwt:SecretKey", "SuperSecretKeyForProductionTesting1234567890!" }
        };

        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(configValues)
            .Build();

        // Act
        services.AddInfrastructureServices(configuration, envMock);
        var provider = services.BuildServiceProvider();
        using var scope = provider.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        // Assert
        dbContext.Database.ProviderName.Should().Be("Microsoft.EntityFrameworkCore.SqlServer");
    }

    [Fact]
    public void Production_WhenDatabaseProviderSetToSqlite_ForcesSqlServer_AndDoesNotExecuteSqlite()
    {
        // Arrange
        var services = new ServiceCollection();
        var envMock = Substitute.For<IHostEnvironment>();
        envMock.EnvironmentName.Returns(Environments.Production);

        var configValues = new Dictionary<string, string?>
        {
            { "DatabaseProvider", "Sqlite" },
            { "ConnectionStrings:DefaultConnection", "Server=tcp:site105187.database.windows.net,1433;Database=posdb;User ID=user;Password=pass;" },
            { "Jwt:SecretKey", "SuperSecretKeyForProductionTesting1234567890!" }
        };

        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(configValues)
            .Build();

        // Act
        services.AddInfrastructureServices(configuration, envMock);
        var provider = services.BuildServiceProvider();
        using var scope = provider.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        // Assert - Even if DatabaseProvider is set to Sqlite in config, Production environment forces SqlServer!
        dbContext.Database.ProviderName.Should().Be("Microsoft.EntityFrameworkCore.SqlServer");
    }

    [Fact]
    public void Production_WithConnectionStringStartingWithServer_DoesNotTriggerSqliteDirectoryCreation()
    {
        // Arrange
        var services = new ServiceCollection();
        var envMock = Substitute.For<IHostEnvironment>();
        envMock.EnvironmentName.Returns(Environments.Production);

        var configValues = new Dictionary<string, string?>
        {
            { "ConnectionStrings:DefaultConnection", "Server=tcp:site105187.database.windows.net;Initial Catalog=pos;User ID=u;Password=p;" },
            { "Jwt:SecretKey", "SuperSecretKeyForProductionTesting1234567890!" }
        };

        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(configValues)
            .Build();

        // Act
        Action act = () =>
        {
            services.AddInfrastructureServices(configuration, envMock);
            var provider = services.BuildServiceProvider();
            using var scope = provider.CreateScope();
            var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            _ = dbContext.Database.ProviderName;
        };

        // Assert - must NOT throw UnauthorizedAccessException or fail
        act.Should().NotThrow<UnauthorizedAccessException>();
    }
}
