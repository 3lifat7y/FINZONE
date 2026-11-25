using System.Reflection;
using FluentAssertions;
using MediatR;
using NetArchTest.Rules;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Common;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;

namespace PosSystem.UnitTests.Architecture;

public class ModularArchitectureTests
{
    private const string DomainNamespace = "PosSystem.Domain";
    private const string ApplicationNamespace = "PosSystem.Application";
    private const string InfrastructureNamespace = "PosSystem.Infrastructure";
    private const string ApiNamespace = "PosSystem.Api";

    private static readonly Assembly DomainAssembly = typeof(BaseEntity<>).Assembly;
    private static readonly Assembly ApplicationAssembly = typeof(PosSystem.Application.DependencyInjection).Assembly;
    private static readonly Assembly InfrastructureAssembly = typeof(PosSystem.Infrastructure.DependencyInjection).Assembly;

    [Fact]
    public void CleanArchitecture_Domain_MustNotReferenceApplicationInfrastructureOrApi()
    {
        var forbiddenProjects = new[]
        {
            ApplicationNamespace,
            InfrastructureNamespace,
            ApiNamespace
        };

        var result = Types.InAssembly(DomainAssembly)
            .ShouldNot()
            .HaveDependencyOnAny(forbiddenProjects)
            .GetResult();

        result.IsSuccessful.Should().BeTrue("Domain layer must have zero dependencies on other layers.");
    }

    [Fact]
    public void CleanArchitecture_Application_MustNotReferenceInfrastructureOrApi()
    {
        var forbiddenProjects = new[]
        {
            InfrastructureNamespace,
            ApiNamespace
        };

        var result = Types.InAssembly(ApplicationAssembly)
            .ShouldNot()
            .HaveDependencyOnAny(forbiddenProjects)
            .GetResult();

        result.IsSuccessful.Should().BeTrue("Application layer must not depend on Infrastructure or Api layers.");
    }

    [Fact]
    public void CleanArchitecture_Infrastructure_MustNotReferenceApi()
    {
        var result = Types.InAssembly(InfrastructureAssembly)
            .ShouldNot()
            .HaveDependencyOn(ApiNamespace)
            .GetResult();

        result.IsSuccessful.Should().BeTrue("Infrastructure layer must not depend on the Api layer.");
    }

    [Fact]
    public void CleanArchitecture_ProjectReferences_MustHaveNoCircularDependencies()
    {
        var domainRefs = DomainAssembly.GetReferencedAssemblies().Select(a => a.Name).ToList();
        var appRefs = ApplicationAssembly.GetReferencedAssemblies().Select(a => a.Name).ToList();
        var infraRefs = InfrastructureAssembly.GetReferencedAssemblies().Select(a => a.Name).ToList();

        domainRefs.Should().NotContain("PosSystem.Application");
        domainRefs.Should().NotContain("PosSystem.Infrastructure");
        domainRefs.Should().NotContain("PosSystem.Api");

        appRefs.Should().NotContain("PosSystem.Infrastructure");
        appRefs.Should().NotContain("PosSystem.Api");
        appRefs.Should().Contain("PosSystem.Domain");

        infraRefs.Should().NotContain("PosSystem.Api");
        infraRefs.Should().Contain("PosSystem.Application");
        infraRefs.Should().Contain("PosSystem.Domain");
    }

    [Fact]
    public void Handlers_MustNotDirectlyDependOnOtherHandlers()
    {
        var handlerTypes = ApplicationAssembly.GetTypes()
            .Where(t => t.IsClass && !t.IsAbstract && t.GetInterfaces()
                .Any(i => i.IsGenericType && (
                    i.GetGenericTypeDefinition() == typeof(IRequestHandler<,>) ||
                    i.GetGenericTypeDefinition() == typeof(IRequestHandler<>))))
            .ToList();

        handlerTypes.Should().NotBeEmpty("Application must contain MediatR request handlers.");

        var allHandlerTypeNames = new HashSet<string>(handlerTypes.Select(h => h.Name));

        foreach (var handler in handlerTypes)
        {
            var constructors = handler.GetConstructors();
            foreach (var constructor in constructors)
            {
                var parameters = constructor.GetParameters();
                foreach (var param in parameters)
                {
                    allHandlerTypeNames.Should().NotContain(
                        param.ParameterType.Name,
                        $"Handler '{handler.Name}' directly injects handler '{param.ParameterType.Name}'. Cross-feature coordination must go through MediatR ISender or public application contracts.");
                }
            }
        }
    }

    [Fact]
    public void EssentialApplicationContracts_MustBeImplementedInInfrastructure()
    {
        var requiredContracts = new List<Type>
        {
            typeof(IApplicationDbContext),
            typeof(IInventoryService),
            typeof(IBarcodeService),
            typeof(IPasswordHasher),
            typeof(IJwtTokenService),
            typeof(ICurrentUserService),
            typeof(IDateTimeProvider),
            typeof(ITimeZoneService),
            typeof(IBarcodeSequenceGenerator),
            typeof(ISalesInvoiceNumberGenerator),
            typeof(IReturnInvoiceNumberGenerator),
            typeof(IAdminConfiguration),
            typeof(ITenantContext),
            typeof(ITenantStorageService),
            typeof(ITenantCacheService),
            typeof(ITenantScopeExecutor)
        };

        var infrastructureTypes = InfrastructureAssembly.GetTypes()
            .Where(t => t.IsClass && !t.IsAbstract)
            .ToList();

        foreach (var contract in requiredContracts)
        {
            var implementor = infrastructureTypes.FirstOrDefault(t => contract.IsAssignableFrom(t));
            implementor.Should().NotBeNull($"Contract '{contract.Name}' must have a concrete implementation in PosSystem.Infrastructure.");
        }
    }

    [Fact]
    public void SpeculativeFacadesAndEventBuses_MustNotBeIntroduced()
    {
        var forbiddenNames = new[]
        {
            "IIdentityModule",
            "IPosModule",
            "ITenancyModule",
            "ISubscriptionModule",
            "IAiModule",
            "IEventBus",
            "IIntegrationEvent",
            "IIntegrationEventHandler"
        };

        var allTypes = ApplicationAssembly.GetTypes().Concat(DomainAssembly.GetTypes());

        foreach (var name in forbiddenNames)
        {
            allTypes.Select(t => t.Name).Should().NotContain(
                name,
                $"Speculative abstraction '{name}' is prohibited in Phase 01 unless approved by owner with a concrete consumer.");
        }
    }

    [Fact]
    public void LogicalModules_DomainEntities_MustBelongToExplicitLogicalModule()
    {
        var entityTypes = DomainAssembly.GetTypes()
            .Where(t => t.IsClass && !t.IsAbstract && typeof(BaseEntity<int>).IsAssignableFrom(t))
            .Select(t => t.Name)
            .ToList();

        entityTypes.Should().NotBeEmpty();

        var identityEntities = new HashSet<string>
        {
            nameof(AppUser),
            nameof(UserSectionPermission),
            nameof(SystemAuthSetting)
        };

        var posEntities = new HashSet<string>
        {
            nameof(Product),
            nameof(Category),
            nameof(Supplier),
            nameof(Customer),
            nameof(CustomerBalanceAdjustment),
            nameof(InventoryItem),
            nameof(SalesInvoice),
            nameof(SalesInvoiceItem),
            nameof(SalePayment),
            nameof(PurchaseInvoice),
            nameof(PurchaseInvoiceItem),
            nameof(Return),
            nameof(ReturnItem),
            nameof(Barcode),
            nameof(BarcodeHistory),
            nameof(BarcodeReservation),
            nameof(RestaurantTable),
            nameof(KitchenOrderTicket),
            nameof(RestaurantModifierGroup),
            nameof(RestaurantModifierOption),
            nameof(InventoryBatch),
            nameof(PromotionRule),
            nameof(ProductVariant),
            nameof(InventorySerialUnit)
        };

        var allowedModuleEntities = new HashSet<string>(identityEntities.Concat(posEntities));

        foreach (var entity in entityTypes)
        {
            allowedModuleEntities.Should().Contain(
                entity,
                $"Entity '{entity}' must be explicitly mapped to an identified logical module (Identity or POS Core).");
        }
    }
}
