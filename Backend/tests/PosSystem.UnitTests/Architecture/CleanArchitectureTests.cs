using FluentAssertions;
using NetArchTest.Rules;
using PosSystem.Domain.Common;

namespace PosSystem.UnitTests.Architecture;

public class CleanArchitectureTests
{
    private const string DomainNamespace = "PosSystem.Domain";
    private const string ApplicationNamespace = "PosSystem.Application";
    private const string InfrastructureNamespace = "PosSystem.Infrastructure";
    private const string ApiNamespace = "PosSystem.Api";

    [Fact]
    public void Domain_ShouldNotHaveDependencyOn_OtherProjects()
    {
        var assembly = typeof(BaseEntity<>).Assembly;

        var otherProjects = new[]
        {
            ApplicationNamespace,
            InfrastructureNamespace,
            ApiNamespace
        };

        var result = Types.InAssembly(assembly)
            .ShouldNot()
            .HaveDependencyOnAny(otherProjects)
            .GetResult();

        result.IsSuccessful.Should().BeTrue("Domain layer must have zero dependencies on other solution projects.");
    }

    [Fact]
    public void Application_ShouldNotHaveDependencyOn_InfrastructureOrApi()
    {
        var assembly = typeof(PosSystem.Application.DependencyInjection).Assembly;

        var forbiddenProjects = new[]
        {
            InfrastructureNamespace,
            ApiNamespace
        };

        var result = Types.InAssembly(assembly)
            .ShouldNot()
            .HaveDependencyOnAny(forbiddenProjects)
            .GetResult();

        result.IsSuccessful.Should().BeTrue("Application layer must not depend on Infrastructure or Api layers.");
    }
}
