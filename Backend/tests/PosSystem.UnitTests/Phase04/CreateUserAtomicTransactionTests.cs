using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Storage;
using NSubstitute;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Users.Commands.CreateUser;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Phase04;

public class CreateUserAtomicTransactionTests
{
    private readonly IPasswordHasher _passwordHasher = new PasswordHasher();
    private readonly IDateTimeProvider _dateTimeProvider = new DateTimeProvider();
    private readonly Guid _activeTenantId = Guid.NewGuid();

    private static DbContextOptions<ApplicationDbContext> CreateInMemoryOptions()
    {
        return new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase("CreateUserTestDb_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;
    }

    [Fact]
    public async Task CreateUser_WhenInActiveStore_PersistsBothUserAndTenantMembershipTogether()
    {
        var options = CreateInMemoryOptions();
        await using var context = new TestableApplicationDbContext(options);

        var currentUser = Substitute.For<ICurrentUserService>();
        currentUser.UserId.Returns(1);
        currentUser.TenantId.Returns(_activeTenantId);

        var handler = new CreateUserCommandHandler(context, _passwordHasher, currentUser, _dateTimeProvider);
        var command = new CreateUserCommand("سارة أحمد", "01012345678", "Password@123", new[] { Sections.Sales }, Roles.User);

        var result = await handler.Handle(command, CancellationToken.None);

        result.Should().NotBeNull();
        result.Id.Should().BeGreaterThan(0);

        // Verify AppUser exists
        var userInDb = await context.AppUsers.FirstOrDefaultAsync(u => u.Id == result.Id);
        userInDb.Should().NotBeNull();
        userInDb!.PhoneNumber.Should().Be("01012345678");

        // Verify TenantMembership exists in PendingPinEnrollment
        var membershipInDb = await context.TenantMemberships.FirstOrDefaultAsync(m => m.UserId == result.Id && m.TenantId == _activeTenantId);
        membershipInDb.Should().NotBeNull();
        membershipInDb!.Status.Should().Be(MembershipStatus.PendingPinEnrollment);
        membershipInDb.Role.Should().Be(StoreRoles.Cashier);

        // Verify transaction was committed
        await context.MockTransaction.Received(1).CommitAsync(Arg.Any<CancellationToken>());
        await context.MockTransaction.DidNotReceive().RollbackAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task CreateUser_WhenPersistenceFails_ExplicitlyRollsBackTransactionAndPreventsPartialCommit()
    {
        var options = CreateInMemoryOptions();
        await using var context = new TestableApplicationDbContext(options)
        {
            ShouldFailOnSecondSave = true
        };

        var currentUser = Substitute.For<ICurrentUserService>();
        currentUser.UserId.Returns(1);
        currentUser.TenantId.Returns(_activeTenantId);

        var handler = new CreateUserCommandHandler(context, _passwordHasher, currentUser, _dateTimeProvider);
        var command = new CreateUserCommand("محمد كمال", "01099887766", "Password@123", new[] { Sections.Sales }, Roles.User);

        // Act & Assert
        var act = async () => await handler.Handle(command, CancellationToken.None);
        await act.Should().ThrowAsync<DbUpdateException>("Failure during membership persistence must throw");

        // Verification: RollbackAsync was explicitly called!
        await context.MockTransaction.Received(1).RollbackAsync(Arg.Any<CancellationToken>());

        // CommitAsync was NEVER called!
        await context.MockTransaction.DidNotReceive().CommitAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task CreateUser_WhenAllSucceeds_CommitsTransactionExplicitly()
    {
        var options = CreateInMemoryOptions();
        await using var context = new TestableApplicationDbContext(options);

        var currentUser = Substitute.For<ICurrentUserService>();
        currentUser.UserId.Returns(1);
        currentUser.TenantId.Returns(_activeTenantId);

        var handler = new CreateUserCommandHandler(context, _passwordHasher, currentUser, _dateTimeProvider);
        var command = new CreateUserCommand("عمر طارق", "01055443322", "Password@123", new[] { Sections.Sales }, Roles.User);

        var result = await handler.Handle(command, CancellationToken.None);

        result.Should().NotBeNull();

        // Verification: CommitAsync was explicitly called!
        await context.MockTransaction.Received(1).CommitAsync(Arg.Any<CancellationToken>());

        // RollbackAsync was NEVER called!
        await context.MockTransaction.DidNotReceive().RollbackAsync(Arg.Any<CancellationToken>());
    }

    private class TestableApplicationDbContext : ApplicationDbContext
    {
        public IDbContextTransaction MockTransaction { get; } = Substitute.For<IDbContextTransaction>();
        public bool ShouldFailOnSecondSave { get; set; }
        private int _saveCount = 0;

        public TestableApplicationDbContext(DbContextOptions<ApplicationDbContext> options) : base(options) { }

        public override Task<IDbContextTransaction> BeginTransactionAsync(CancellationToken cancellationToken = default)
        {
            return Task.FromResult(MockTransaction);
        }

        public override async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
        {
            _saveCount++;
            if (_saveCount > 1 && ShouldFailOnSecondSave)
            {
                throw new DbUpdateException("Simulated database failure during TenantMembership persistence", (Exception?)null);
            }
            return await base.SaveChangesAsync(cancellationToken);
        }
    }
}
