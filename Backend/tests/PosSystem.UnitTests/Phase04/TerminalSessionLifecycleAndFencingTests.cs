using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Distributed;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using NSubstitute;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Phase04;

public class TerminalSessionLifecycleAndFencingTests
{
    private readonly ApplicationDbContext _context;
    private readonly PersonalPinService _pinService;
    private readonly IDistributedCache _cache;
    private readonly TerminalSessionService _sessionService;
    private readonly Guid _tenantId = Guid.NewGuid();
    private readonly AppUser _testUser;
    private readonly TenantMembership _membership;

    public TerminalSessionLifecycleAndFencingTests()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(databaseName: "TerminalSessionTestDb_" + Guid.NewGuid())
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
        _cache = Substitute.For<IDistributedCache>();

        _sessionService = new TerminalSessionService(_context, _pinService, _cache, tenantContext);

        // Seed Tenant
        _context.Tenants.Add(new Tenant(_tenantId, "Store A", "store-a", true));

        // Seed User
        _testUser = new AppUser("cashier1", "01099998888", "Cashier One", "hash", Roles.User);
        _testUser.Activate();
        _context.AppUsers.Add(_testUser);
        _context.SaveChanges();

        // Seed Membership with PIN 4060
        _membership = new TenantMembership(_tenantId, _testUser.Id, StoreRoles.Cashier, MembershipStatus.PendingPinEnrollment);
        var (hash, salt, pepper) = _pinService.HashPin("4060");
        _membership.EnrollPin(hash, salt, "SHA512", 220000, pepper);
        _context.TenantMemberships.Add(_membership);
        _context.SaveChanges();
    }

    [Fact]
    public async Task CreateSession_CreatesActiveUnlockedSession_WithVersionOne()
    {
        var session = await _sessionService.CreateSessionAsync(_tenantId, _testUser.Id, _membership.Id, "Register-01");

        Assert.NotNull(session);
        Assert.True(session.IsActive);
        Assert.False(session.IsLocked);
        Assert.Equal(1, session.SessionVersion);
        Assert.Equal(_tenantId, session.TenantId);
        Assert.Equal(_testUser.Id, session.UserId);
        Assert.Equal("Register-01", session.DeviceId);
    }

    [Fact]
    public async Task LockSession_SetsIsLockedTrue_AndIncrementsSessionVersion()
    {
        var session = await _sessionService.CreateSessionAsync(_tenantId, _testUser.Id, _membership.Id, "Register-01");
        var initialVersion = session.SessionVersion;

        await _sessionService.LockSessionAsync(session.Id, _testUser.Id);

        var updated = await _sessionService.GetSessionAsync(session.Id);
        Assert.True(updated.IsLocked);
        Assert.True(updated.IsActive);
        Assert.Equal(initialVersion + 1, updated.SessionVersion);
    }

    [Fact]
    public async Task LockSession_OtherUserAttempt_ThrowsUnauthorizedSessionAccess()
    {
        var session = await _sessionService.CreateSessionAsync(_tenantId, _testUser.Id, _membership.Id, "Register-01");

        var ex = await Assert.ThrowsAsync<BusinessRuleValidationException>(() =>
            _sessionService.LockSessionAsync(session.Id, requestingUserId: 999));

        Assert.Equal("UNAUTHORIZED_SESSION_ACCESS", ex.ErrorCode);
    }

    [Fact]
    public async Task UnlockSession_ValidPin_UnlocksSession_AndIncrementsSessionVersion()
    {
        var session = await _sessionService.CreateSessionAsync(_tenantId, _testUser.Id, _membership.Id, "Register-01");
        await _sessionService.LockSessionAsync(session.Id, _testUser.Id);

        var lockedVersion = (await _sessionService.GetSessionAsync(session.Id)).SessionVersion;

        await _sessionService.UnlockSessionAsync(session.Id, _testUser.Id, "4060");

        var unlocked = await _sessionService.GetSessionAsync(session.Id);
        Assert.False(unlocked.IsLocked);
        Assert.True(unlocked.IsActive);
        Assert.Equal(lockedVersion + 1, unlocked.SessionVersion);
    }

    [Fact]
    public async Task UnlockSession_IncorrectPin_ThrowsInvalidPin_AndRecordsFailedAttempt()
    {
        var session = await _sessionService.CreateSessionAsync(_tenantId, _testUser.Id, _membership.Id, "Register-01");
        await _sessionService.LockSessionAsync(session.Id, _testUser.Id);

        var ex = await Assert.ThrowsAsync<BusinessRuleValidationException>(() =>
            _sessionService.UnlockSessionAsync(session.Id, _testUser.Id, "4061"));

        Assert.Equal("INVALID_PIN", ex.ErrorCode);

        var membershipInDb = await _context.TenantMemberships.FindAsync(_membership.Id);
        Assert.NotNull(membershipInDb);
        Assert.Equal(1, membershipInDb.FailedPinAttempts);
    }

    [Fact]
    public async Task UnlockSession_TerminatedSession_ThrowsSessionTerminatedException()
    {
        var session = await _sessionService.CreateSessionAsync(_tenantId, _testUser.Id, _membership.Id, "Register-01");
        await _sessionService.RevokeSessionAsync(session.Id, _testUser.Id, "Shift ended");

        await Assert.ThrowsAsync<SessionTerminatedException>(() =>
            _sessionService.UnlockSessionAsync(session.Id, _testUser.Id, "4060"));
    }

    [Fact]
    public async Task RevokeSession_TerminatesSession_AndRevokesRefreshTokens()
    {
        var session = await _sessionService.CreateSessionAsync(_tenantId, _testUser.Id, _membership.Id, "Register-01");

        // Add refresh token for this session
        var refreshToken = new RefreshToken(session.Id, _testUser.Id, _tenantId, "tokenhash123", DateTime.UtcNow.AddDays(7), Guid.NewGuid());
        _context.RefreshTokens.Add(refreshToken);
        await _context.SaveChangesAsync();

        await _sessionService.RevokeSessionAsync(session.Id, _testUser.Id, "Operator logged out");

        var updatedSession = await _sessionService.GetSessionAsync(session.Id);
        Assert.False(updatedSession.IsActive);
        Assert.NotNull(updatedSession.TerminatedAtUtc);
        Assert.Equal("Operator logged out", updatedSession.TerminationReason);

        var updatedRt = await _context.RefreshTokens.FindAsync(refreshToken.Id);
        Assert.NotNull(updatedRt);
        Assert.True(updatedRt.IsRevoked);
    }

    [Fact]
    public async Task ValidateSessionAsync_ValidSessionAndTokenVersion_ReturnsTrue()
    {
        var session = await _sessionService.CreateSessionAsync(_tenantId, _testUser.Id, _membership.Id, "Register-01");

        var isValid = await _sessionService.ValidateSessionAsync(session.Id, _membership.TokenVersion, session.SessionVersion);
        Assert.True(isValid);
    }

    [Fact]
    public async Task ValidateSessionAsync_StaleSessionVersion_ReturnsFalse()
    {
        var session = await _sessionService.CreateSessionAsync(_tenantId, _testUser.Id, _membership.Id, "Register-01");
        await _sessionService.LockSessionAsync(session.Id, _testUser.Id);

        // Validating with previous version (1) when current is 2
        var isValid = await _sessionService.ValidateSessionAsync(session.Id, _membership.TokenVersion, expectedSessionVersion: 1);
        Assert.False(isValid);
    }

    [Fact]
    public async Task UnlockSession_LegacyNullPinLength_CapturesLengthOnSuccessfulUnlock()
    {
        var legacyUser = new AppUser("legacy_cashier", "01099991111", "Legacy Cashier", "hash", Roles.User);
        legacyUser.Activate();
        _context.AppUsers.Add(legacyUser);

        var legacyMembership = new TenantMembership(_tenantId, legacyUser.Id, StoreRoles.Cashier, MembershipStatus.PendingPinEnrollment);
        var (hash, salt, pepper) = _pinService.HashPin("4060");
        legacyMembership.EnrollPin(hash, salt, "SHA512", 220000, pepper, pinLength: null); // Legacy null length
        _context.TenantMemberships.Add(legacyMembership);
        await _context.SaveChangesAsync();

        Assert.Null(legacyMembership.PinLength);

        var session = await _sessionService.CreateSessionAsync(_tenantId, legacyUser.Id, legacyMembership.Id, "Register-02");
        await _sessionService.LockSessionAsync(session.Id, legacyUser.Id);

        // Unlock with valid 4-digit PIN
        await _sessionService.UnlockSessionAsync(session.Id, legacyUser.Id, "4060");

        var updatedMembership = await _context.TenantMemberships.FindAsync(legacyMembership.Id);
        Assert.NotNull(updatedMembership);
        Assert.Equal((byte)4, updatedMembership.PinLength);
    }

    [Fact]
    public async Task UnlockSession_LegacyNullPinLength_WrongPin_DoesNotCapturePinLength()
    {
        var legacyUser = new AppUser("legacy_cashier2", "01099992222", "Legacy Cashier 2", "hash", Roles.User);
        legacyUser.Activate();
        _context.AppUsers.Add(legacyUser);

        var legacyMembership = new TenantMembership(_tenantId, legacyUser.Id, StoreRoles.Cashier, MembershipStatus.PendingPinEnrollment);
        var (hash, salt, pepper) = _pinService.HashPin("4060");
        legacyMembership.EnrollPin(hash, salt, "SHA512", 220000, pepper, pinLength: null);
        _context.TenantMemberships.Add(legacyMembership);
        await _context.SaveChangesAsync();

        var session = await _sessionService.CreateSessionAsync(_tenantId, legacyUser.Id, legacyMembership.Id, "Register-03");
        await _sessionService.LockSessionAsync(session.Id, legacyUser.Id);

        await Assert.ThrowsAsync<BusinessRuleValidationException>(() =>
            _sessionService.UnlockSessionAsync(session.Id, legacyUser.Id, "9999"));

        var updatedMembership = await _context.TenantMemberships.FindAsync(legacyMembership.Id);
        Assert.NotNull(updatedMembership);
        Assert.Null(updatedMembership.PinLength);
    }
}
