using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Caching.Distributed;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using NSubstitute;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.Commands.EnrollPersonalPin;
using PosSystem.Application.Features.Auth.Commands.LockTerminal;
using PosSystem.Application.Features.Auth.Commands.UnlockTerminal;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Application.Features.Auth.Queries.GetTerminalStatus;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Phase04;

public class TerminalRestartAndRestorationTests
{
    private readonly ApplicationDbContext _context;
    private readonly IPersonalPinService _pinService;
    private readonly ITerminalSessionService _sessionService;
    private readonly ICurrentUserService _currentUserService;
    private readonly IJwtTokenService _jwtTokenService;
    private readonly IRefreshTokenService _refreshTokenService;
    private readonly IDateTimeProvider _dateTimeProvider;
    private readonly Guid _tenantId = Guid.NewGuid();
    private readonly AppUser _testUser;
    private readonly TenantMembership _membership;

    public TerminalRestartAndRestorationTests()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase("TerminalRestartTestDb_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;

        var tenantContext = Substitute.For<ITenantContext>();
        tenantContext.TenantId.Returns(_tenantId);
        tenantContext.IsResolved.Returns(true);

        _context = new ApplicationDbContext(options, tenantContext: tenantContext);

        var config = Substitute.For<IConfiguration>();
        var env = Substitute.For<IHostEnvironment>();
        env.EnvironmentName.Returns(Environments.Development);
        config["Authentication:PinPepper:Current"].Returns("v1");
        config["Authentication:PinPepper:Keys:v1"].Returns("FinzoneDevTestingPinPepperSecret20261121!V1Key32BytesLong");

        _pinService = new PersonalPinService(config, env);
        var cache = Substitute.For<IDistributedCache>();

        _sessionService = new TerminalSessionService(_context, _pinService, cache, tenantContext);

        _currentUserService = Substitute.For<ICurrentUserService>();
        _jwtTokenService = Substitute.For<IJwtTokenService>();
        _refreshTokenService = Substitute.For<IRefreshTokenService>();
        _dateTimeProvider = Substitute.For<IDateTimeProvider>();
        _dateTimeProvider.UtcNow.Returns(DateTime.UtcNow);

        // Seed Tenant
        var tenant = new Tenant(_tenantId, "Supermarket Al-Amal", "alamal-pos", true);
        _context.Tenants.Add(tenant);

        // Seed User
        _testUser = new AppUser("cashier_hassan", "01012345678", "Hassan Ahmed", "password_hash", Roles.User);
        _testUser.Activate();
        _context.AppUsers.Add(_testUser);
        _context.SaveChanges();

        // Seed Membership with PIN 1234
        _membership = new TenantMembership(_tenantId, _testUser.Id, StoreRoles.Cashier, MembershipStatus.Active);
        var (hash, salt, pepper) = _pinService.HashPin("1234");
        _membership.EnrollPin(hash, salt, "SHA512", 220000, pepper);
        _context.TenantMemberships.Add(_membership);
        _context.SaveChanges();

        // Default mock CurrentUser
        _currentUserService.UserId.Returns(_testUser.Id);
        _currentUserService.TenantId.Returns(_tenantId);
    }

    [Fact]
    public async Task GetTerminalStatusQuery_ReturnsValidDto_WhenSessionIsActive()
    {
        var session = await _sessionService.CreateSessionAsync(_tenantId, _testUser.Id, _membership.Id, "Terminal-1");
        _currentUserService.SessionId.Returns(session.Id);

        var handler = new GetTerminalStatusQueryHandler(_context, _currentUserService, _sessionService, _dateTimeProvider);
        var query = new GetTerminalStatusQuery(LockOnCheck: false);

        var result = await handler.Handle(query, CancellationToken.None);

        result.Should().NotBeNull();
        result.IsActive.Should().BeTrue();
        result.IsLocked.Should().BeFalse();
        result.FullName.Should().Be("Hassan Ahmed");
        result.StoreName.Should().Be("Supermarket Al-Amal");
        result.Role.Should().Be(StoreRoles.Cashier);
        result.IsLockedOut.Should().BeFalse();
        result.SessionId.Should().Be(session.Id);
    }

    [Fact]
    public async Task GetTerminalStatusQuery_WhenLockOnCheckTrue_LocksSessionAndReturnsLockedTrue()
    {
        var session = await _sessionService.CreateSessionAsync(_tenantId, _testUser.Id, _membership.Id, "Terminal-1");
        _currentUserService.SessionId.Returns(session.Id);

        var handler = new GetTerminalStatusQueryHandler(_context, _currentUserService, _sessionService, _dateTimeProvider);
        var query = new GetTerminalStatusQuery(LockOnCheck: true);

        var result = await handler.Handle(query, CancellationToken.None);

        result.Should().NotBeNull();
        result.IsActive.Should().BeTrue();
        result.IsLocked.Should().BeTrue(); // Confirmed locked on check

        var sessionInDb = await _context.TerminalSessions.FindAsync(session.Id);
        sessionInDb!.IsLocked.Should().BeTrue();
    }

    [Fact]
    public async Task GetTerminalStatusQuery_WhenMembershipIsLockedOut_ReturnsIsAccountLockedTrue()
    {
        var session = await _sessionService.CreateSessionAsync(_tenantId, _testUser.Id, _membership.Id, "Terminal-1");
        _currentUserService.SessionId.Returns(session.Id);

        var now = DateTime.UtcNow;
        _dateTimeProvider.UtcNow.Returns(now);

        // Lock out membership by recording 5 failed attempts
        for (int i = 0; i < 5; i++)
        {
            _membership.RecordFailedPinAttempt(now, 5, 15);
        }
        await _context.SaveChangesAsync();

        var handler = new GetTerminalStatusQueryHandler(_context, _currentUserService, _sessionService, _dateTimeProvider);
        var query = new GetTerminalStatusQuery(LockOnCheck: false);

        var result = await handler.Handle(query, CancellationToken.None);

        result.IsLockedOut.Should().BeTrue();
        result.LockoutRemainingSeconds.Should().BeGreaterThan(0);
        result.IsLocked.Should().BeTrue(); // Locked out membership forces locked status
    }

    [Fact]
    public async Task EnrollPersonalPinCommand_CreatesSessionAndRefreshToken_AndReturnsValidResponse()
    {
        // Setup pending membership
        var pendingMembership = new TenantMembership(_tenantId, _testUser.Id, StoreRoles.Cashier, MembershipStatus.PendingPinEnrollment);
        _context.TenantMemberships.Add(pendingMembership);
        await _context.SaveChangesAsync();

        _jwtTokenService.GenerateSessionToken(
            Arg.Any<AppUser>(),
            Arg.Any<TenantMembership>(),
            Arg.Any<TerminalSession>(),
            Arg.Any<IEnumerable<string>>())
            .Returns(("fake_jwt_token_enrolled", DateTime.UtcNow.AddMinutes(15)));

        var rtEntity = new RefreshToken(Guid.NewGuid(), _testUser.Id, _tenantId, "hashed_rt", DateTime.UtcNow.AddDays(7), Guid.NewGuid());
        _refreshTokenService.CreateRefreshToken(
            Arg.Any<Guid>(),
            Arg.Any<int>(),
            Arg.Any<Guid>(),
            Arg.Any<Guid?>(),
            Arg.Any<int>())
            .Returns(("new_refresh_token_abc", rtEntity));

        var handler = new EnrollPersonalPinCommandHandler(
            _context,
            _currentUserService,
            _pinService,
            _jwtTokenService,
            _refreshTokenService);

        var command = new EnrollPersonalPinCommand(pendingMembership.Id, "4826");
        var response = await handler.Handle(command, CancellationToken.None);

        response.Should().NotBeNull();
        response.Token.Should().Be("fake_jwt_token_enrolled");
        response.RefreshToken.Should().Be("new_refresh_token_abc");
        response.SessionId.Should().NotBeEmpty();
        response.MembershipId.Should().Be(pendingMembership.Id);
        response.TenantId.Should().Be(_tenantId);

        // Verify membership is now Active and PIN is set
        var updatedMembership = await _context.TenantMemberships.FindAsync(pendingMembership.Id);
        updatedMembership!.Status.Should().Be(MembershipStatus.Active);
        updatedMembership.PinHash.Should().NotBeNull();

        // Verify TerminalSession was created
        var sessionInDb = await _context.TerminalSessions.FirstOrDefaultAsync(s => s.Id == response.SessionId);
        sessionInDb.Should().NotBeNull();
        sessionInDb!.IsActive.Should().BeTrue();
        sessionInDb.IsLocked.Should().BeFalse();
    }

    [Fact]
    public async Task UnlockTerminalCommand_WithValidPin_UnlocksSessionSuccessfully()
    {
        var session = await _sessionService.CreateSessionAsync(_tenantId, _testUser.Id, _membership.Id, "Terminal-1");
        await _sessionService.LockSessionAsync(session.Id, _testUser.Id);

        var lockHandler = new UnlockTerminalCommandHandler(_sessionService, _currentUserService);
        var command = new UnlockTerminalCommand(session.Id, "1234");

        await lockHandler.Handle(command, CancellationToken.None);

        var updatedSession = await _sessionService.GetSessionAsync(session.Id);
        updatedSession.IsLocked.Should().BeFalse();
        updatedSession.IsActive.Should().BeTrue();
    }

    [Fact]
    public async Task UnlockTerminalCommand_WithInvalidPin_ThrowsInvalidPin_AndIncrementsFailedAttempts()
    {
        var session = await _sessionService.CreateSessionAsync(_tenantId, _testUser.Id, _membership.Id, "Terminal-1");
        await _sessionService.LockSessionAsync(session.Id, _testUser.Id);

        var lockHandler = new UnlockTerminalCommandHandler(_sessionService, _currentUserService);
        var command = new UnlockTerminalCommand(session.Id, "9999");

        var act = () => lockHandler.Handle(command, CancellationToken.None);
        var ex = await act.Should().ThrowAsync<BusinessRuleValidationException>();
        ex.Which.ErrorCode.Should().Be("INVALID_PIN");

        var updatedMembership = await _context.TenantMemberships.FindAsync(_membership.Id);
        updatedMembership!.FailedPinAttempts.Should().Be(1);
    }

    [Fact]
    public async Task UnlockTerminalCommand_AfterFiveFailedAttempts_LocksOutMembership()
    {
        var session = await _sessionService.CreateSessionAsync(_tenantId, _testUser.Id, _membership.Id, "Terminal-1");
        await _sessionService.LockSessionAsync(session.Id, _testUser.Id);

        var lockHandler = new UnlockTerminalCommandHandler(_sessionService, _currentUserService);

        for (int i = 0; i < 4; i++)
        {
            var act = () => lockHandler.Handle(new UnlockTerminalCommand(session.Id, "9999"), CancellationToken.None);
            await act.Should().ThrowAsync<BusinessRuleValidationException>();
        }

        // 5th attempt triggers lockout
        var finalAct = () => lockHandler.Handle(new UnlockTerminalCommand(session.Id, "9999"), CancellationToken.None);
        var ex = await finalAct.Should().ThrowAsync<BusinessRuleValidationException>();
        ex.Which.ErrorCode.Should().Be("MEMBERSHIP_LOCKED_OUT");

        var updatedMembership = await _context.TenantMemberships.FindAsync(_membership.Id);
        updatedMembership!.FailedPinAttempts.Should().Be(5);
        updatedMembership.LockoutEndUtc.Should().NotBeNull();
        updatedMembership.LockoutEndUtc!.Value.Should().BeAfter(DateTime.UtcNow);
    }
}
