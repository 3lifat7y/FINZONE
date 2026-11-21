using System.Security;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Common;
using PosSystem.Infrastructure.Persistence.Interceptors;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Tenancy;

public class TenantSaveChangesInterceptorTests
{
    public class TestTenantEntity : BaseEntity<int>, ITenantEntity
    {
        public string Name { get; set; } = string.Empty;
        public Guid TenantId { get; set; }
        public bool IsDeleted { get; set; }
    }

    public class TestNonTenantEntity : BaseEntity<int>
    {
        public string Title { get; set; } = string.Empty;
    }

    public class TestIsolationDbContext : DbContext
    {
        private readonly TenantSaveChangesInterceptor _tenantInterceptor;
        private readonly ITenantContext _tenantContext;

        public TestIsolationDbContext(
            DbContextOptions<TestIsolationDbContext> options,
            TenantSaveChangesInterceptor tenantInterceptor,
            ITenantContext tenantContext)
            : base(options)
        {
            _tenantInterceptor = tenantInterceptor;
            _tenantContext = tenantContext;
        }

        public DbSet<TestTenantEntity> TenantEntities => Set<TestTenantEntity>();
        public DbSet<TestNonTenantEntity> NonTenantEntities => Set<TestNonTenantEntity>();

        protected override void OnConfiguring(DbContextOptionsBuilder optionsBuilder)
        {
            optionsBuilder.AddInterceptors(_tenantInterceptor);
            base.OnConfiguring(optionsBuilder);
        }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            modelBuilder.Entity<TestTenantEntity>()
                .HasQueryFilter(e => !e.IsDeleted && (_tenantContext.TenantId == null || e.TenantId == _tenantContext.TenantId));

            base.OnModelCreating(modelBuilder);
        }
    }

    private static TestIsolationDbContext CreateDbContext(ITenantContext tenantContext, string dbName)
    {
        var interceptor = new TenantSaveChangesInterceptor(tenantContext);
        var options = new DbContextOptionsBuilder<TestIsolationDbContext>()
            .UseInMemoryDatabase(dbName)
            .Options;

        return new TestIsolationDbContext(options, interceptor, tenantContext);
    }

    [Fact]
    public async Task AddEntity_WithEmptyTenantId_WhenTenantResolved_ShouldAutoAssignTenantId()
    {
        var tenantContext = new TenantContext();
        var currentTenant = Guid.NewGuid();
        tenantContext.SetTenant(currentTenant);

        using var db = CreateDbContext(tenantContext, Guid.NewGuid().ToString());

        var entity = new TestTenantEntity { Name = "Tenant Item" };
        db.TenantEntities.Add(entity);
        await db.SaveChangesAsync();

        entity.TenantId.Should().Be(currentTenant);
    }

    [Fact]
    public async Task AddEntity_WithEmptyTenantId_WhenTenantUnresolved_ShouldThrowInvalidOperationException()
    {
        var tenantContext = new TenantContext(); // Unresolved
        using var db = CreateDbContext(tenantContext, Guid.NewGuid().ToString());

        var entity = new TestTenantEntity { Name = "Unassigned Item" };
        db.TenantEntities.Add(entity);

        var act = async () => await db.SaveChangesAsync();

        await act.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("*tenant context is unresolved or missing*");
    }

    [Fact]
    public async Task AddEntity_WithNonEmptyTenantId_WhenTenantUnresolved_ShouldThrowInvalidOperationException()
    {
        var tenantContext = new TenantContext(); // Unresolved
        using var db = CreateDbContext(tenantContext, Guid.NewGuid().ToString());

        var entity = new TestTenantEntity { Name = "PreSet Tenant Item", TenantId = Guid.NewGuid() };
        db.TenantEntities.Add(entity);

        var act = async () => await db.SaveChangesAsync();

        await act.Should().ThrowAsync<InvalidOperationException>()
            .WithMessage("*tenant context is unresolved or missing*");
    }

    [Fact]
    public async Task AddEntity_WithMatchingExplicitTenantId_ShouldSucceed()
    {
        var tenantContext = new TenantContext();
        var currentTenant = Guid.NewGuid();
        tenantContext.SetTenant(currentTenant);

        using var db = CreateDbContext(tenantContext, Guid.NewGuid().ToString());

        var entity = new TestTenantEntity { Name = "Explicit Item", TenantId = currentTenant };
        db.TenantEntities.Add(entity);
        await db.SaveChangesAsync();

        entity.TenantId.Should().Be(currentTenant);
    }

    [Fact]
    public async Task AddEntity_WithConflictingTenantId_ShouldThrowSecurityException()
    {
        var tenantContext = new TenantContext();
        var currentTenant = Guid.NewGuid();
        var foreignTenant = Guid.NewGuid();
        tenantContext.SetTenant(currentTenant);

        using var db = CreateDbContext(tenantContext, Guid.NewGuid().ToString());

        var entity = new TestTenantEntity { Name = "Spoofed Item", TenantId = foreignTenant };
        db.TenantEntities.Add(entity);

        var act = async () => await db.SaveChangesAsync();

        await act.Should().ThrowAsync<SecurityException>()
            .WithMessage("*Cross-tenant creation prohibited*");
    }

    [Fact]
    public async Task UpdateEntity_AttemptingToMutateTenantId_ShouldThrowSecurityException()
    {
        var tenantContext = new TenantContext();
        var currentTenant = Guid.NewGuid();
        tenantContext.SetTenant(currentTenant);

        var dbName = Guid.NewGuid().ToString();
        using (var db = CreateDbContext(tenantContext, dbName))
        {
            var entity = new TestTenantEntity { Name = "Original Item", TenantId = currentTenant };
            db.TenantEntities.Add(entity);
            await db.SaveChangesAsync();
        }

        using (var db = CreateDbContext(tenantContext, dbName))
        {
            var loaded = await db.TenantEntities.FirstAsync();
            loaded.TenantId = Guid.NewGuid(); // Mutate TenantId

            var act = async () => await db.SaveChangesAsync();

            await act.Should().ThrowAsync<SecurityException>()
                .WithMessage("*TenantId is immutable and cannot be updated*");
        }
    }

    [Fact]
    public async Task ModifyEntity_FromAnotherTenantContext_ShouldThrowSecurityException()
    {
        var tenantA = Guid.NewGuid();
        var tenantB = Guid.NewGuid();
        var dbName = Guid.NewGuid().ToString();

        var contextA = new TenantContext();
        contextA.SetTenant(tenantA);

        using (var db = CreateDbContext(contextA, dbName))
        {
            var entity = new TestTenantEntity { Name = "Tenant A Item", TenantId = tenantA };
            db.TenantEntities.Add(entity);
            await db.SaveChangesAsync();
        }

        var contextB = new TenantContext();
        contextB.SetTenant(tenantB);

        using (var db = CreateDbContext(contextB, dbName))
        {
            // Bypass query filter to simulate malicious entity tracking
            var loaded = await db.TenantEntities.IgnoreQueryFilters().FirstAsync();
            loaded.Name = "Tampered Name";

            var act = async () => await db.SaveChangesAsync();

            await act.Should().ThrowAsync<SecurityException>()
                .WithMessage("*Cross-tenant modification prohibited*");
        }
    }

    [Fact]
    public async Task NonTenantEntity_ShouldSaveUnhindered()
    {
        var tenantContext = new TenantContext(); // Unresolved
        using var db = CreateDbContext(tenantContext, Guid.NewGuid().ToString());

        var entity = new TestNonTenantEntity { Title = "Global Platform Setting" };
        db.NonTenantEntities.Add(entity);
        await db.SaveChangesAsync();

        entity.Id.Should().BeGreaterThan(0);
    }

    [Fact]
    public async Task ModifyEntity_WhenTenantUnresolved_ShouldThrowInvalidOperationException()
    {
        var tenantContext = new TenantContext();
        var tenantId = Guid.NewGuid();
        tenantContext.SetTenant(tenantId);

        var dbName = Guid.NewGuid().ToString();
        using (var db = CreateDbContext(tenantContext, dbName))
        {
            var entity = new TestTenantEntity { Name = "Item", TenantId = tenantId };
            db.TenantEntities.Add(entity);
            await db.SaveChangesAsync();
        }

        var unresolvedContext = new TenantContext(); // Unresolved
        using (var db = CreateDbContext(unresolvedContext, dbName))
        {
            var entity = await db.TenantEntities.FirstAsync();
            entity.Name = "Modified Name";

            var act = async () => await db.SaveChangesAsync();

            await act.Should().ThrowAsync<InvalidOperationException>()
                .WithMessage("*tenant context is unresolved or missing*");
        }
    }

    [Fact]
    public async Task DeleteEntity_WhenTenantUnresolved_ShouldThrowInvalidOperationException()
    {
        var tenantContext = new TenantContext();
        var tenantId = Guid.NewGuid();
        tenantContext.SetTenant(tenantId);

        var dbName = Guid.NewGuid().ToString();
        using (var db = CreateDbContext(tenantContext, dbName))
        {
            var entity = new TestTenantEntity { Name = "Item", TenantId = tenantId };
            db.TenantEntities.Add(entity);
            await db.SaveChangesAsync();
        }

        var unresolvedContext = new TenantContext(); // Unresolved
        using (var db = CreateDbContext(unresolvedContext, dbName))
        {
            var entity = await db.TenantEntities.FirstAsync();
            db.TenantEntities.Remove(entity);

            var act = async () => await db.SaveChangesAsync();

            await act.Should().ThrowAsync<InvalidOperationException>()
                .WithMessage("*tenant context is unresolved or missing*");
        }
    }

    [Fact]
    public async Task QueryFilter_ShouldIsolateTenantsAndFilterSoftDeleted()
    {
        var tenantA = Guid.NewGuid();
        var tenantB = Guid.NewGuid();
        var dbName = Guid.NewGuid().ToString();

        var contextA = new TenantContext();
        contextA.SetTenant(tenantA);

        using (var dbA = CreateDbContext(contextA, dbName))
        {
            dbA.TenantEntities.AddRange(
                new TestTenantEntity { Name = "A1 Active", TenantId = tenantA, IsDeleted = false },
                new TestTenantEntity { Name = "A2 Deleted", TenantId = tenantA, IsDeleted = true }
            );
            await dbA.SaveChangesAsync();
        }

        var contextB = new TenantContext();
        contextB.SetTenant(tenantB);

        using (var dbB = CreateDbContext(contextB, dbName))
        {
            dbB.TenantEntities.Add(
                new TestTenantEntity { Name = "B1 Active", TenantId = tenantB, IsDeleted = false }
            );
            await dbB.SaveChangesAsync();
        }

        using (var dbA = CreateDbContext(contextA, dbName))
        {
            var resultsA = await dbA.TenantEntities.ToListAsync();
            resultsA.Should().ContainSingle();
            resultsA.First().Name.Should().Be("A1 Active");
        }
    }
}
