using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using NSubstitute;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.Commands.ChangePersonalPin;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Phase04;

public class ChangePersonalPinCommandTests
{
    private readonly IPersonalPinService _pinService;
    private readonly Guid _tenantId = Guid.NewGuid();
    private readonly int _userId = 77;

    public ChangePersonalPinCommandTests()
    {
        var config = Substitute.For<IConfiguration>();
        var env = Substitute.For<IHostEnvironment>();

        env.EnvironmentName.Returns(Environments.Development);
        config["Authentication:PinPepper:Current"].Returns("v1");
        config["Authentication:PinPepper:Keys:v1"].Returns("FinzoneDevTestingPinPepperSecret20261121!V1Key32BytesLong");

        _pinService = new PersonalPinService(config, env);
    }

    private static DbContextOptions<ApplicationDbContext> CreateInMemoryOptions()
    {
        return new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase("ChangePinTestDb_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;
    }

    private (ApplicationDbContext Context, TenantMembership Membership) SeedMembership(string currentPin = "5928")
    {
        var options = CreateInMemoryOptions();
        var context = new ApplicationDbContext(options);

        var membership = new TenantMembership(_tenantId, _userId, StoreRoles.Cashier, MembershipStatus.PendingPinEnrollment);
        var (hash, salt, pepper) = _pinService.HashPin(currentPin);
        membership.EnrollPin(hash, salt, "SHA512", 220000, pepper);

        context.TenantMemberships.Add(membership);
        context.SaveChanges();

        return (context, membership);
    }

    [Fact]
    public void Validator_WhenConfirmNewPinDoesNotMatch_HasValidationError()
    {
        var validator = new ChangePersonalPinCommandValidator();
        var command = new ChangePersonalPinCommand("5928", "8472", "8473");

        var result = validator.Validate(command);

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(ChangePersonalPinCommand.ConfirmNewPin));
    }

    [Theory]
    [InlineData("123")]
    [InlineData("1234567")]
    [InlineData("abcd")]
    public void Validator_WhenPinFormatInvalid_HasValidationError(string invalidPin)
    {
        var validator = new ChangePersonalPinCommandValidator();
        var command = new ChangePersonalPinCommand(invalidPin, "8472", "8472");

        var result = validator.Validate(command);

        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public async Task Handle_WithValidCredentials_SuccessfullyChangesPinAndLogsAudit()
    {
        var (context, membership) = SeedMembership("5928");

        var currentUserService = Substitute.For<ICurrentUserService>();
        currentUserService.UserId.Returns(_userId);
        currentUserService.TenantId.Returns(_tenantId);
        currentUserService.MembershipId.Returns(membership.Id);

        var handler = new ChangePersonalPinCommandHandler(
            context,
            currentUserService,
            _pinService);

        var command = new ChangePersonalPinCommand("5928", "9381", "9381");

        await handler.Handle(command, CancellationToken.None);

        // Verification: PIN credentials updated
        var updatedMembership = await context.TenantMemberships.FindAsync(membership.Id);
        updatedMembership.Should().NotBeNull();
        updatedMembership!.FailedPinAttempts.Should().Be(0);

        // Verify new PIN succeeds and old PIN fails
        _pinService.VerifyPin("9381", updatedMembership.PinHash!, updatedMembership.PinSalt!, updatedMembership.PepperVersion).Should().BeTrue();
        _pinService.VerifyPin("5928", updatedMembership.PinHash!, updatedMembership.PinSalt!, updatedMembership.PepperVersion).Should().BeFalse();

        // Verify security outbox audit message
        var outboxMessage = await context.SecurityOutboxMessages.FirstOrDefaultAsync();
        outboxMessage.Should().NotBeNull();
        outboxMessage!.EventType.Should().Be("PersonalPinChanged");
        outboxMessage.Payload.Should().Contain(_tenantId.ToString());
    }

    [Fact]
    public async Task Handle_WithIncorrectCurrentPin_IncrementsFailedAttemptsAndThrows()
    {
        var (context, membership) = SeedMembership("5928");

        var currentUserService = Substitute.For<ICurrentUserService>();
        currentUserService.UserId.Returns(_userId);
        currentUserService.TenantId.Returns(_tenantId);
        currentUserService.MembershipId.Returns(membership.Id);

        var handler = new ChangePersonalPinCommandHandler(
            context,
            currentUserService,
            _pinService);

        var command = new ChangePersonalPinCommand("1112", "9381", "9381");

        var act = () => handler.Handle(command, CancellationToken.None);

        var ex = await act.Should().ThrowAsync<BusinessRuleValidationException>();
        ex.Which.ErrorCode.Should().Be("INVALID_CURRENT_PIN");

        var updatedMembership = await context.TenantMemberships.FindAsync(membership.Id);
        updatedMembership!.FailedPinAttempts.Should().Be(1);
    }

    [Fact]
    public async Task Handle_After5FailedAttempts_LocksAccountFor15Minutes()
    {
        var (context, membership) = SeedMembership("5928");

        var currentUserService = Substitute.For<ICurrentUserService>();
        currentUserService.UserId.Returns(_userId);
        currentUserService.TenantId.Returns(_tenantId);
        currentUserService.MembershipId.Returns(membership.Id);

        var handler = new ChangePersonalPinCommandHandler(
            context,
            currentUserService,
            _pinService);

        var command = new ChangePersonalPinCommand("9999", "9381", "9381");

        // 4 failed attempts
        for (int i = 0; i < 4; i++)
        {
            await Assert.ThrowsAsync<BusinessRuleValidationException>(() => handler.Handle(command, CancellationToken.None));
        }

        // 5th attempt locks out
        await Assert.ThrowsAsync<BusinessRuleValidationException>(() => handler.Handle(command, CancellationToken.None));

        var lockedMembership = await context.TenantMemberships.FindAsync(membership.Id);
        lockedMembership!.FailedPinAttempts.Should().Be(5);
        lockedMembership.LockoutEndUtc.Should().NotBeNull();
        lockedMembership.LockoutEndUtc.Should().BeAfter(DateTime.UtcNow);

        // 6th attempt is rejected because account is locked out
        var lockoutAct = () => handler.Handle(command, CancellationToken.None);
        var ex = await lockoutAct.Should().ThrowAsync<BusinessRuleValidationException>();
        ex.Which.ErrorCode.Should().Be("MEMBERSHIP_LOCKED_OUT");
    }

    [Theory]
    [InlineData("9381")]
    [InlineData("40601")]
    [InlineData("592814")]
    public async Task Handle_WithValidFourToSixDigitNewPin_SuccessfullyChangesPin(string newPin)
    {
        var (context, membership) = SeedMembership("5928");

        var currentUserService = Substitute.For<ICurrentUserService>();
        currentUserService.UserId.Returns(_userId);
        currentUserService.TenantId.Returns(_tenantId);
        currentUserService.MembershipId.Returns(membership.Id);

        var handler = new ChangePersonalPinCommandHandler(
            context,
            currentUserService,
            _pinService);

        var command = new ChangePersonalPinCommand("5928", newPin, newPin);

        await handler.Handle(command, CancellationToken.None);

        var updatedMembership = await context.TenantMemberships.FindAsync(membership.Id);
        _pinService.VerifyPin(newPin, updatedMembership!.PinHash!, updatedMembership.PinSalt!, updatedMembership.PepperVersion).Should().BeTrue();
    }

    [Theory]
    [InlineData("0000")] // Repeated zeros (4)
    [InlineData("1111")] // Repeating digit (4)
    [InlineData("1234")] // Sequential ascending (4)
    [InlineData("4321")] // Sequential descending (4)
    [InlineData("1212")] // Repeating pattern (4)
    [InlineData("2580")] // Keyboard pattern (4)
    [InlineData("00000")] // Repeating digit (5)
    [InlineData("12345")] // Sequential ascending (5)
    [InlineData("654321")] // Sequential descending (6)
    [InlineData("987654")] // Sequential descending (6)
    [InlineData("000123")] // Leading zeros + sequence (6)
    public async Task Handle_WithAnyValidNumericFourToSixDigitNewPin_SuccessfullyChangesPin(string newPin)
    {
        var (context, membership) = SeedMembership("5928");

        var currentUserService = Substitute.For<ICurrentUserService>();
        currentUserService.UserId.Returns(_userId);
        currentUserService.TenantId.Returns(_tenantId);
        currentUserService.MembershipId.Returns(membership.Id);

        var handler = new ChangePersonalPinCommandHandler(
            context,
            currentUserService,
            _pinService);

        var command = new ChangePersonalPinCommand("5928", newPin, newPin);

        await handler.Handle(command, CancellationToken.None);

        var updatedMembership = await context.TenantMemberships.FindAsync(membership.Id);
        _pinService.VerifyPin(newPin, updatedMembership!.PinHash!, updatedMembership.PinSalt!, updatedMembership.PepperVersion).Should().BeTrue();
    }

    [Fact]
    public async Task Handle_WhenNewPinMatchesCurrentPin_RejectsWithBusinessRuleValidationException()
    {
        var (context, membership) = SeedMembership("5928");

        var currentUserService = Substitute.For<ICurrentUserService>();
        currentUserService.UserId.Returns(_userId);
        currentUserService.TenantId.Returns(_tenantId);
        currentUserService.MembershipId.Returns(membership.Id);

        var handler = new ChangePersonalPinCommandHandler(
            context,
            currentUserService,
            _pinService);

        var command = new ChangePersonalPinCommand("5928", "5928", "5928");

        var act = () => handler.Handle(command, CancellationToken.None);

        var ex = await act.Should().ThrowAsync<BusinessRuleValidationException>();
        ex.Which.ErrorCode.Should().Be("PIN_CANNOT_BE_SAME");
    }

    [Fact]
    public async Task Handle_WhenUnauthenticated_ThrowsUnauthorizedAccessException()
    {
        var (context, _) = SeedMembership("5928");

        var currentUserService = Substitute.For<ICurrentUserService>();
        currentUserService.UserId.Returns((int?)null);

        var handler = new ChangePersonalPinCommandHandler(
            context,
            currentUserService,
            _pinService);

        var command = new ChangePersonalPinCommand("5928", "9381", "9381");

        var act = () => handler.Handle(command, CancellationToken.None);

        await act.Should().ThrowAsync<UnauthorizedAccessException>()
            .WithMessage("*يجب تسجيل الدخول لتغيير رمز PIN*");
    }

    [Fact]
    public async Task Handle_PinChangeDoesNotAffectAnotherMembershipsPin()
    {
        var options = CreateInMemoryOptions();
        var context = new ApplicationDbContext(options);

        // Membership 1 (Target user)
        var membership1 = new TenantMembership(_tenantId, _userId, StoreRoles.Cashier, MembershipStatus.PendingPinEnrollment);
        var (hash1, salt1, pepper1) = _pinService.HashPin("5928");
        membership1.EnrollPin(hash1, salt1, "SHA512", 220000, pepper1);

        // Membership 2 (Another user in same or different store)
        var otherUserId = 99;
        var membership2 = new TenantMembership(_tenantId, otherUserId, StoreRoles.Cashier, MembershipStatus.PendingPinEnrollment);
        var (hash2, salt2, pepper2) = _pinService.HashPin("4060");
        membership2.EnrollPin(hash2, salt2, "SHA512", 220000, pepper2);

        context.TenantMemberships.AddRange(membership1, membership2);
        await context.SaveChangesAsync();

        var currentUserService = Substitute.For<ICurrentUserService>();
        currentUserService.UserId.Returns(_userId);
        currentUserService.TenantId.Returns(_tenantId);
        currentUserService.MembershipId.Returns(membership1.Id);

        var handler = new ChangePersonalPinCommandHandler(
            context,
            currentUserService,
            _pinService);

        // User 1 changes PIN to "1234" (sequential ascending, now permitted)
        var command = new ChangePersonalPinCommand("5928", "1234", "1234");
        await handler.Handle(command, CancellationToken.None);

        // Assert Membership 1 PIN is updated to 1234
        var updatedMem1 = await context.TenantMemberships.FindAsync(membership1.Id);
        _pinService.VerifyPin("1234", updatedMem1!.PinHash!, updatedMem1.PinSalt!, updatedMem1.PepperVersion).Should().BeTrue();

        // Assert Membership 2 PIN is completely unaffected and remains 4060
        var untouchedMem2 = await context.TenantMemberships.FindAsync(membership2.Id);
        untouchedMem2!.PinHash.Should().Be(hash2);
        untouchedMem2.PinSalt.Should().Be(salt2);
        _pinService.VerifyPin("4060", untouchedMem2.PinHash!, untouchedMem2.PinSalt!, untouchedMem2.PepperVersion).Should().BeTrue();
        _pinService.VerifyPin("1234", untouchedMem2.PinHash!, untouchedMem2.PinSalt!, untouchedMem2.PepperVersion).Should().BeFalse();
    }
}
