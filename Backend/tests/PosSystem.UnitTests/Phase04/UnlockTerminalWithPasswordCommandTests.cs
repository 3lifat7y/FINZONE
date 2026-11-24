using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Caching.Distributed;
using Microsoft.Extensions.Logging;
using NSubstitute;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.Commands.UnlockTerminalWithPassword;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Persistence;
using Xunit;

namespace PosSystem.UnitTests.Phase04;

public class UnlockTerminalWithPasswordCommandTests
{
    private readonly Guid _tenantId = Guid.NewGuid();
    private readonly int _userId = 42;
    private readonly IPasswordHasher _passwordHasher;
    private readonly ITerminalSessionService _sessionService;
    private readonly ICurrentUserService _currentUserService;
    private readonly IDistributedCache _cache;
    private readonly ILogger<UnlockTerminalWithPasswordCommandHandler> _logger;

    public UnlockTerminalWithPasswordCommandTests()
    {
        _passwordHasher = Substitute.For<IPasswordHasher>();
        _sessionService = Substitute.For<ITerminalSessionService>();
        _currentUserService = Substitute.For<ICurrentUserService>();
        _cache = Substitute.For<IDistributedCache>();
        _logger = Substitute.For<ILogger<UnlockTerminalWithPasswordCommandHandler>>();

        _currentUserService.UserId.Returns(_userId);
        _currentUserService.TenantId.Returns(_tenantId);
    }

    private static DbContextOptions<ApplicationDbContext> CreateInMemoryOptions()
    {
        return new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase("UnlockTerminalWithPasswordTestDb_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;
    }

    private (ApplicationDbContext Context, AppUser User, TenantMembership Membership, TerminalSession Session) SeedData(
        bool isMembershipActive = true,
        string membershipStatus = MembershipStatus.Active,
        Guid? membershipTenantId = null)
    {
        var options = CreateInMemoryOptions();
        var context = new ApplicationDbContext(options);

        var user = new AppUser("cashier1", "01011112222", "Test Cashier", "hashed_pwd_123", Roles.User);
        user.Activate();
        context.AppUsers.Add(user);

        var mTenantId = membershipTenantId ?? _tenantId;
        var membership = new TenantMembership(mTenantId, user.Id, StoreRoles.Cashier, membershipStatus);
        if (isMembershipActive)
        {
            membership.EnrollPin("hash", "salt", "SHA512", 220000, "v1", pinLength: 4);
        }
        context.TenantMemberships.Add(membership);

        var session = new TerminalSession(_tenantId, user.Id, membership.Id, "POS-01");
        session.Lock();
        context.TerminalSessions.Add(session);

        context.SaveChanges();

        return (context, user, membership, session);
    }

    [Fact]
    public void Validator_EmptySessionIdOrPassword_FailsValidation()
    {
        var validator = new UnlockTerminalWithPasswordCommandValidator();

        var invalidCommand1 = new UnlockTerminalWithPasswordCommand(Guid.Empty, "password123");
        var result1 = validator.Validate(invalidCommand1);
        result1.IsValid.Should().BeFalse();
        result1.Errors.Should().Contain(e => e.PropertyName == nameof(UnlockTerminalWithPasswordCommand.SessionId));

        var invalidCommand2 = new UnlockTerminalWithPasswordCommand(Guid.NewGuid(), "");
        var result2 = validator.Validate(invalidCommand2);
        result2.IsValid.Should().BeFalse();
        result2.Errors.Should().Contain(e => e.PropertyName == nameof(UnlockTerminalWithPasswordCommand.Password));
    }

    // 1. Active membership can unlock its own locked terminal
    [Fact]
    public async Task Handle_ActiveMembership_UnlocksOwnLockedTerminal()
    {
        var (context, user, membership, session) = SeedData();

        membership.RecordFailedPinAttempt(DateTime.UtcNow);
        membership.RecordFailedPinAttempt(DateTime.UtcNow);
        await context.SaveChangesAsync();

        membership.FailedPinAttempts.Should().Be(2);
        session.IsLocked.Should().BeTrue();

        _currentUserService.UserId.Returns(user.Id);
        _currentUserService.TenantId.Returns(_tenantId);
        _sessionService.GetSessionAsync(session.Id, Arg.Any<CancellationToken>())
            .Returns(session);
        _passwordHasher.VerifyPassword(user.PasswordHash, "SecretPassword123")
            .Returns(true);

        var handler = new UnlockTerminalWithPasswordCommandHandler(
            context,
            _sessionService,
            _currentUserService,
            _passwordHasher,
            _cache,
            _logger);

        var command = new UnlockTerminalWithPasswordCommand(session.Id, "SecretPassword123");
        await handler.Handle(command, CancellationToken.None);

        session.IsLocked.Should().BeFalse();
        membership.FailedPinAttempts.Should().Be(0);

        var outboxMessage = await context.SecurityOutboxMessages.FirstOrDefaultAsync(m => m.EventType == "SessionUnlockedWithPassword");
        outboxMessage.Should().NotBeNull();
        outboxMessage!.Payload.Should().Contain(session.Id.ToString());

        await _cache.Received(1).RemoveAsync($"session:{session.Id}:locked", Arg.Any<CancellationToken>());
    }

    // 2. Inactive membership cannot unlock
    [Fact]
    public async Task Handle_InactiveMembership_ThrowsBusinessRuleValidationException_DoesNotUnlock()
    {
        var (context, user, membership, session) = SeedData(isMembershipActive: false, membershipStatus: MembershipStatus.PendingPinEnrollment);

        _currentUserService.UserId.Returns(user.Id);
        _sessionService.GetSessionAsync(session.Id, Arg.Any<CancellationToken>())
            .Returns(session);

        var handler = new UnlockTerminalWithPasswordCommandHandler(
            context,
            _sessionService,
            _currentUserService,
            _passwordHasher,
            _cache,
            _logger);

        var command = new UnlockTerminalWithPasswordCommand(session.Id, "SecretPassword123");
        Func<Task> act = async () => await handler.Handle(command, CancellationToken.None);

        var ex = await act.Should().ThrowAsync<BusinessRuleValidationException>();
        ex.Which.ErrorCode.Should().Be("MEMBERSHIP_INACTIVE");

        session.IsLocked.Should().BeTrue();
        await _cache.DidNotReceive().RemoveAsync(Arg.Any<string>(), Arg.Any<CancellationToken>());
    }

    // 3. Missing membership cannot unlock
    [Fact]
    public async Task Handle_MissingMembership_ThrowsBusinessRuleValidationException_DoesNotUnlock()
    {
        var options = CreateInMemoryOptions();
        var context = new ApplicationDbContext(options);

        var user = new AppUser("cashier1", "01011112222", "Test Cashier", "hashed_pwd_123", Roles.User);
        user.Activate();
        context.AppUsers.Add(user);

        // Session references a non-existent membership ID
        var nonExistentMembershipId = Guid.NewGuid();
        var session = new TerminalSession(_tenantId, user.Id, nonExistentMembershipId, "POS-01");
        session.Lock();
        context.TerminalSessions.Add(session);
        await context.SaveChangesAsync();

        _currentUserService.UserId.Returns(user.Id);
        _sessionService.GetSessionAsync(session.Id, Arg.Any<CancellationToken>())
            .Returns(session);

        var handler = new UnlockTerminalWithPasswordCommandHandler(
            context,
            _sessionService,
            _currentUserService,
            _passwordHasher,
            _cache,
            _logger);

        var command = new UnlockTerminalWithPasswordCommand(session.Id, "SecretPassword123");
        Func<Task> act = async () => await handler.Handle(command, CancellationToken.None);

        var ex = await act.Should().ThrowAsync<BusinessRuleValidationException>();
        ex.Which.ErrorCode.Should().Be("MEMBERSHIP_INACTIVE");

        session.IsLocked.Should().BeTrue();
    }

    // 4. Membership from another tenant cannot unlock
    [Fact]
    public async Task Handle_MembershipFromAnotherTenant_ThrowsBusinessRuleValidationException_DoesNotUnlock()
    {
        var otherTenantId = Guid.NewGuid();
        var (context, user, membership, session) = SeedData(membershipTenantId: otherTenantId);

        _currentUserService.UserId.Returns(user.Id);
        _currentUserService.TenantId.Returns(_tenantId);
        _sessionService.GetSessionAsync(session.Id, Arg.Any<CancellationToken>())
            .Returns(session);

        var handler = new UnlockTerminalWithPasswordCommandHandler(
            context,
            _sessionService,
            _currentUserService,
            _passwordHasher,
            _cache,
            _logger);

        var command = new UnlockTerminalWithPasswordCommand(session.Id, "SecretPassword123");
        Func<Task> act = async () => await handler.Handle(command, CancellationToken.None);

        var ex = await act.Should().ThrowAsync<BusinessRuleValidationException>();
        ex.Which.ErrorCode.Should().Be("MEMBERSHIP_SESSION_MISMATCH");

        session.IsLocked.Should().BeTrue();
    }

    // 5. Session from another terminal or user cannot be unlocked
    [Fact]
    public async Task Handle_SessionBelongsToOtherUser_ThrowsUnauthorizedSessionAccess()
    {
        var (context, user, membership, session) = SeedData();

        // Calling user is 999, session owner is user.Id (42)
        _currentUserService.UserId.Returns(999);
        _sessionService.GetSessionAsync(session.Id, Arg.Any<CancellationToken>())
            .Returns(session);

        var handler = new UnlockTerminalWithPasswordCommandHandler(
            context,
            _sessionService,
            _currentUserService,
            _passwordHasher,
            _cache,
            _logger);

        var command = new UnlockTerminalWithPasswordCommand(session.Id, "SecretPassword123");
        Func<Task> act = async () => await handler.Handle(command, CancellationToken.None);

        var ex = await act.Should().ThrowAsync<BusinessRuleValidationException>();
        ex.Which.ErrorCode.Should().Be("UNAUTHORIZED_SESSION_ACCESS");

        session.IsLocked.Should().BeTrue();
    }

    [Fact]
    public async Task Handle_SessionFromOtherTenant_ThrowsCrossTenantSessionAccess()
    {
        var (context, user, membership, session) = SeedData();

        // User belongs to tenant A, but calling context says tenant B
        var otherTenantId = Guid.NewGuid();
        _currentUserService.UserId.Returns(user.Id);
        _currentUserService.TenantId.Returns(otherTenantId);

        _sessionService.GetSessionAsync(session.Id, Arg.Any<CancellationToken>())
            .Returns(session);

        var handler = new UnlockTerminalWithPasswordCommandHandler(
            context,
            _sessionService,
            _currentUserService,
            _passwordHasher,
            _cache,
            _logger);

        var command = new UnlockTerminalWithPasswordCommand(session.Id, "SecretPassword123");
        Func<Task> act = async () => await handler.Handle(command, CancellationToken.None);

        var ex = await act.Should().ThrowAsync<BusinessRuleValidationException>();
        ex.Which.ErrorCode.Should().Be("CROSS_TENANT_SESSION_ACCESS");

        session.IsLocked.Should().BeTrue();
    }

    // 6. Terminated session cannot be revived
    [Fact]
    public async Task Handle_SessionIsTerminated_ThrowsSessionTerminatedException()
    {
        var (context, user, membership, session) = SeedData();
        session.Terminate("Shift ended");

        _currentUserService.UserId.Returns(user.Id);
        _sessionService.GetSessionAsync(session.Id, Arg.Any<CancellationToken>())
            .Returns(session);

        var handler = new UnlockTerminalWithPasswordCommandHandler(
            context,
            _sessionService,
            _currentUserService,
            _passwordHasher,
            _cache,
            _logger);

        var command = new UnlockTerminalWithPasswordCommand(session.Id, "SecretPassword123");
        Func<Task> act = async () => await handler.Handle(command, CancellationToken.None);

        await act.Should().ThrowAsync<SessionTerminatedException>();
        session.IsLocked.Should().BeFalse(); // Terminate clears lock, remains inactive
        session.IsActive.Should().BeFalse();
    }

    // 7. Successful password fallback removes the Redis lock key
    [Fact]
    public async Task Handle_SuccessfulPasswordFallback_RemovesRedisLockKey()
    {
        var (context, user, membership, session) = SeedData();

        _currentUserService.UserId.Returns(user.Id);
        _currentUserService.TenantId.Returns(_tenantId);
        _sessionService.GetSessionAsync(session.Id, Arg.Any<CancellationToken>())
            .Returns(session);
        _passwordHasher.VerifyPassword(user.PasswordHash, "SecretPassword123")
            .Returns(true);

        var handler = new UnlockTerminalWithPasswordCommandHandler(
            context,
            _sessionService,
            _currentUserService,
            _passwordHasher,
            _cache,
            _logger);

        var command = new UnlockTerminalWithPasswordCommand(session.Id, "SecretPassword123");
        await handler.Handle(command, CancellationToken.None);

        await _cache.Received(1).RemoveAsync($"session:{session.Id}:locked", Arg.Any<CancellationToken>());
    }

    // 9. Cache and database state remain consistent on failures
    [Fact]
    public async Task Handle_InvalidPassword_LeavesCacheAndDatabaseStateConsistent()
    {
        var (context, user, membership, session) = SeedData();

        _currentUserService.UserId.Returns(user.Id);
        _sessionService.GetSessionAsync(session.Id, Arg.Any<CancellationToken>())
            .Returns(session);
        _passwordHasher.VerifyPassword(user.PasswordHash, "WrongPassword")
            .Returns(false);

        var handler = new UnlockTerminalWithPasswordCommandHandler(
            context,
            _sessionService,
            _currentUserService,
            _passwordHasher,
            _cache,
            _logger);

        var command = new UnlockTerminalWithPasswordCommand(session.Id, "WrongPassword");
        Func<Task> act = async () => await handler.Handle(command, CancellationToken.None);

        await act.Should().ThrowAsync<UnauthorizedAccessException>()
            .WithMessage("كلمة المرور غير صحيحة.");

        session.IsLocked.Should().BeTrue();
        await _cache.DidNotReceive().RemoveAsync(Arg.Any<string>(), Arg.Any<CancellationToken>());

        var outboxMessage = await context.SecurityOutboxMessages.FirstOrDefaultAsync();
        outboxMessage.Should().BeNull();
    }
}
