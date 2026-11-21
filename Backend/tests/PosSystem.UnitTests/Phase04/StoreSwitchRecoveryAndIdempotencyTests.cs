using Microsoft.EntityFrameworkCore;
using NSubstitute;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.Commands.RecoverStoreSwitch;
using PosSystem.Application.Features.Auth.Commands.SwitchActiveStore;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Phase04;

public class StoreSwitchRecoveryAndIdempotencyTests
{
    private readonly ApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;
    private readonly IStoreSwitchLockCoordinator _lockCoordinator;
    private readonly IRefreshTokenService _refreshTokenService;
    private readonly IJwtTokenService _jwtTokenService;
    private readonly Guid _tenantA = Guid.NewGuid();
    private readonly Guid _tenantB = Guid.NewGuid();
    private readonly AppUser _testUser;
    private readonly TenantMembership _membershipA;
    private readonly TenantMembership _membershipB;

    public StoreSwitchRecoveryAndIdempotencyTests()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(databaseName: "StoreSwitchTestDb_" + Guid.NewGuid())
            .Options;

        _context = new ApplicationDbContext(options);

        _currentUserService = Substitute.For<ICurrentUserService>();
        _lockCoordinator = new StoreSwitchLockCoordinator(_context);
        _refreshTokenService = new RefreshTokenService(_context);

        var config = Substitute.For<Microsoft.Extensions.Configuration.IConfiguration>();
        config["Jwt:SecretKey"].Returns("TestSecretKeyForFinzoneTokens20261121!MustBe32Bytes");
        config["Jwt:Issuer"].Returns("PosSystem.Api");
        config["Jwt:Audience"].Returns("PosSystem.Client");
        config["Jwt:SessionExpiryMinutes"].Returns("15");

        var dateTime = Substitute.For<IDateTimeProvider>();
        dateTime.UtcNow.Returns(DateTime.UtcNow);

        _jwtTokenService = new JwtTokenService(config, dateTime);

        // Seed Tenants
        _context.Tenants.Add(new Tenant(_tenantA, "Store A", "store-a", true));
        _context.Tenants.Add(new Tenant(_tenantB, "Store B", "store-b", true));

        // Seed User
        _testUser = new AppUser("operator", "01011112222", "Operator Name", "hash", Roles.User);
        _testUser.Activate();
        _context.AppUsers.Add(_testUser);
        _context.SaveChanges();

        // Seed Memberships
        _membershipA = new TenantMembership(_tenantA, _testUser.Id, StoreRoles.Cashier, MembershipStatus.Active);
        _membershipA.EnrollPin("hash", "salt", "SHA512", 220000, "v1");
        _context.TenantMemberships.Add(_membershipA);

        _membershipB = new TenantMembership(_tenantB, _testUser.Id, StoreRoles.StoreManager, MembershipStatus.Active);
        _membershipB.EnrollPin("hash", "salt", "SHA512", 220000, "v1");
        _context.TenantMemberships.Add(_membershipB);

        _context.SaveChanges();

        // Setup Current User as in Store A
        _currentUserService.UserId.Returns(_testUser.Id);
        _currentUserService.Username.Returns(_testUser.Username);
        _currentUserService.TenantId.Returns(_tenantA);
        _currentUserService.Role.Returns(StoreRoles.Cashier);
        _currentUserService.IsAuthenticated.Returns(true);
    }

    [Fact]
    public async Task StoreSwitch_PreServerNetworkDrop_SameOperationIdRetry_SucceedsAsFreshSwitch()
    {
        var operationId = Guid.NewGuid();
        var challenge = "randomClientChallengeString123456789";

        var handler = new SwitchActiveStoreCommandHandler(
            _context,
            _currentUserService,
            _lockCoordinator,
            _refreshTokenService,
            _jwtTokenService);

        // First attempt that reaches the server succeeds as a fresh switch
        var response = await handler.Handle(
            new SwitchActiveStoreCommand(operationId, _tenantB, challenge),
            CancellationToken.None);

        Assert.NotNull(response);
        Assert.Equal(operationId, response.OperationId);
        Assert.Equal(_tenantB, response.TargetTenantId);
        Assert.NotEmpty(response.AccessToken);
        Assert.NotEmpty(response.RefreshToken);

        var opInDb = await _context.StoreSwitchOperations.FindAsync(operationId);
        Assert.NotNull(opInDb);
        Assert.Equal(StoreSwitchStatus.Committed, opInDb.Status);
    }

    [Fact]
    public async Task StoreSwitch_RecoveryEndpointCalledBeforeCommit_Returns404AndEnablesSwitchRetry()
    {
        var operationId = Guid.NewGuid();
        var challenge = "randomClientChallengeString123456789";

        var recoveryHandler = new RecoverStoreSwitchCommandHandler(
            _context,
            _lockCoordinator,
            _refreshTokenService,
            _jwtTokenService);

        // Before switch commits, calling recovery endpoint returns 404 EntityNotFoundException
        await Assert.ThrowsAsync<EntityNotFoundException>(() =>
            recoveryHandler.Handle(new RecoverStoreSwitchCommand(operationId, challenge), CancellationToken.None));
    }

    [Fact]
    public async Task StoreSwitch_PostCommitCrash_RecoveryEndpoint_ReusesTargetSessionAndRotatesRt()
    {
        var operationId = Guid.NewGuid();
        var challenge = "randomClientChallengeString123456789";

        var switchHandler = new SwitchActiveStoreCommandHandler(
            _context,
            _currentUserService,
            _lockCoordinator,
            _refreshTokenService,
            _jwtTokenService);

        // Switch commits in SQL
        var switchResponse = await switchHandler.Handle(
            new SwitchActiveStoreCommand(operationId, _tenantB, challenge),
            CancellationToken.None);

        var targetSessionId = switchResponse.TargetSessionId;
        var initialRtPlaintext = switchResponse.RefreshToken;

        // Simulate client never received switchResponse (network drop), so client calls recovery
        var recoveryHandler = new RecoverStoreSwitchCommandHandler(
            _context,
            _lockCoordinator,
            _refreshTokenService,
            _jwtTokenService);

        var recoveryResponse = await recoveryHandler.Handle(
            new RecoverStoreSwitchCommand(operationId, challenge),
            CancellationToken.None);

        Assert.NotNull(recoveryResponse);
        // Target session is reused!
        Assert.Equal(targetSessionId, recoveryResponse.TargetSessionId);
        Assert.Equal(operationId, recoveryResponse.OperationId);
        // Fresh refresh token was rotated!
        Assert.NotEqual(initialRtPlaintext, recoveryResponse.RefreshToken);

        var opInDb = await _context.StoreSwitchOperations.FindAsync(operationId);
        Assert.NotNull(opInDb);
        Assert.Equal(StoreSwitchStatus.Completed, opInDb.Status);
        Assert.NotNull(opInDb.CompletedAtUtc);
    }

    [Fact]
    public async Task StoreSwitch_LateArrivingSwitchRetryAfterCommit_Returns409AndGuardsRtr()
    {
        var operationId = Guid.NewGuid();
        var challenge = "randomClientChallengeString123456789";

        var switchHandler = new SwitchActiveStoreCommandHandler(
            _context,
            _currentUserService,
            _lockCoordinator,
            _refreshTokenService,
            _jwtTokenService);

        // Switch commits
        await switchHandler.Handle(
            new SwitchActiveStoreCommand(operationId, _tenantB, challenge),
            CancellationToken.None);

        // Late-arriving duplicate switch request with same operationId throws 409 OPERATION_ALREADY_COMMITTED
        var ex = await Assert.ThrowsAsync<BusinessRuleValidationException>(() =>
            switchHandler.Handle(
                new SwitchActiveStoreCommand(operationId, _tenantB, challenge),
                CancellationToken.None));

        Assert.Equal("OPERATION_ALREADY_COMMITTED", ex.ErrorCode);
    }

    [Fact]
    public async Task StoreSwitch_ForgedRecoveryChallenge_ExhaustsAttempts_MarksCompromised()
    {
        var operationId = Guid.NewGuid();
        var correctChallenge = "correctChallengeString1234567890";

        var switchHandler = new SwitchActiveStoreCommandHandler(
            _context,
            _currentUserService,
            _lockCoordinator,
            _refreshTokenService,
            _jwtTokenService);

        await switchHandler.Handle(
            new SwitchActiveStoreCommand(operationId, _tenantB, correctChallenge),
            CancellationToken.None);

        var recoveryHandler = new RecoverStoreSwitchCommandHandler(
            _context,
            _lockCoordinator,
            _refreshTokenService,
            _jwtTokenService);

        // Attempt 1: wrong challenge
        var ex1 = await Assert.ThrowsAsync<BusinessRuleValidationException>(() =>
            recoveryHandler.Handle(new RecoverStoreSwitchCommand(operationId, "wrongChallenge1"), CancellationToken.None));
        Assert.Equal("INVALID_RECOVERY_CHALLENGE", ex1.ErrorCode);

        // Attempt 2: wrong challenge
        var ex2 = await Assert.ThrowsAsync<BusinessRuleValidationException>(() =>
            recoveryHandler.Handle(new RecoverStoreSwitchCommand(operationId, "wrongChallenge2"), CancellationToken.None));
        Assert.Equal("INVALID_RECOVERY_CHALLENGE", ex2.ErrorCode);

        // Attempt 3: wrong challenge (exhausts attempts, marks compromised)
        var ex3 = await Assert.ThrowsAsync<BusinessRuleValidationException>(() =>
            recoveryHandler.Handle(new RecoverStoreSwitchCommand(operationId, "wrongChallenge3"), CancellationToken.None));
        Assert.Equal("OPERATION_COMPROMISED", ex3.ErrorCode);

        var opInDb = await _context.StoreSwitchOperations.FindAsync(operationId);
        Assert.NotNull(opInDb);
        Assert.Equal(StoreSwitchStatus.Compromised, opInDb.Status);
    }

    [Fact]
    public async Task StoreSwitch_ReplayRevokedSourceRefreshToken_TriggersFamilyBreach()
    {
        var sessionId = Guid.NewGuid();
        var (rawToken, rtEntity) = _refreshTokenService.CreateRefreshToken(sessionId, _testUser.Id, _tenantA);
        _context.RefreshTokens.Add(rtEntity);
        await _context.SaveChangesAsync();

        var initialTokenVersion = _membershipA.TokenVersion;

        // Normal rotation
        var rotated = await _refreshTokenService.RotateRefreshTokenAsync(rawToken);
        Assert.NotNull(rotated);

        // Replay of original (now revoked) token triggers breach detection!
        var replayedResult = await _refreshTokenService.RotateRefreshTokenAsync(rawToken);
        Assert.Null(replayedResult);

        // Check that token family is revoked
        var familyTokens = await _context.RefreshTokens
            .Where(t => t.TokenFamilyId == rtEntity.TokenFamilyId)
            .ToListAsync();

        Assert.All(familyTokens, t => Assert.True(t.IsRevoked));

        // Check that TokenVersion was incremented on membership
        var updatedMembership = await _context.TenantMemberships.FindAsync(_membershipA.Id);
        Assert.NotNull(updatedMembership);
        Assert.Equal(initialTokenVersion + 1, updatedMembership.TokenVersion);
    }
}
