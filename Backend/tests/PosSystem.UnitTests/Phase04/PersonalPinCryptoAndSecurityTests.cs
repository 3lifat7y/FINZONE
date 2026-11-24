using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using NSubstitute;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Phase04;

public class PersonalPinCryptoAndSecurityTests
{
    private readonly IConfiguration _config;
    private readonly IHostEnvironment _env;
    private readonly PersonalPinService _pinService;

    public PersonalPinCryptoAndSecurityTests()
    {
        _config = Substitute.For<IConfiguration>();
        _env = Substitute.For<IHostEnvironment>();

        _env.EnvironmentName.Returns(Environments.Development);
        _config["Authentication:PinPepper:Current"].Returns("v1");
        _config["Authentication:PinPepper:Keys:v1"].Returns("FinzoneDevTestingPinPepperSecret20261121!V1Key32BytesLong");

        _pinService = new PersonalPinService(_config, _env);
    }

    [Fact]
    public void NormalizeAndValidatePin_StandardAsciiDigits_ReturnsUnchanged()
    {
        var input = "4060";
        var result = _pinService.NormalizeAndValidatePin(input);
        Assert.Equal("4060", result);
    }

    [Fact]
    public void NormalizeAndValidatePin_EasternArabicNumerals_NormalizesToAscii()
    {
        // ٤٠٦٠ = 4060
        var input = "٤٠٦٠";
        var result = _pinService.NormalizeAndValidatePin(input);
        Assert.Equal("4060", result);
    }

    [Fact]
    public void NormalizeAndValidatePin_PersianArabicIndicNumerals_NormalizesToAscii()
    {
        // ۴۰۶۰ = 4060
        var input = "۴۰۶۰";
        var result = _pinService.NormalizeAndValidatePin(input);
        Assert.Equal("4060", result);
    }

    [Theory]
    [InlineData("12")]
    [InlineData("123")] // 3 digits (too short)
    [InlineData("1234567")] // 7 digits (too long)
    [InlineData("")]
    public void NormalizeAndValidatePin_InvalidLength_ThrowsBusinessRuleValidationException(string pin)
    {
        var ex = Assert.Throws<BusinessRuleValidationException>(() => _pinService.NormalizeAndValidatePin(pin));
        Assert.Equal("INVALID_PIN_LENGTH", ex.ErrorCode);
    }

    [Theory]
    [InlineData("1 34")]
    [InlineData(" 1234")]
    [InlineData("1234 ")]
    [InlineData("12a4")]
    [InlineData("12ab")]
    public void NormalizeAndValidatePin_WithWhitespaceOrNonNumeric_ThrowsBusinessRuleValidationException(string pin)
    {
        var ex = Assert.Throws<BusinessRuleValidationException>(() => _pinService.NormalizeAndValidatePin(pin));
        Assert.Equal("INVALID_PIN_CHARACTERS", ex.ErrorCode);
    }

    [Theory]
    [InlineData("4060")]    // 4 digits
    [InlineData("0482")]    // 4 digits (preserves leading zero)
    [InlineData("8371")]    // 4 digits
    [InlineData("40601")]   // 5 digits
    [InlineData("08491")]   // 5 digits (preserves leading zero)
    [InlineData("92745")]   // 5 digits
    [InlineData("406019")]  // 6 digits
    [InlineData("084912")]  // 6 digits (preserves leading zero)
    [InlineData("592814")]  // 6 digits
    public void NormalizeAndValidatePin_ValidFourToSixDigits_ReturnsNormalizedString(string validPin)
    {
        var result = _pinService.NormalizeAndValidatePin(validPin);
        Assert.Equal(validPin, result);
    }

    [Theory]
    [InlineData("0000")]    // Repeated zeros (4) - MUST BE ACCEPTED
    [InlineData("1111")]    // Repeated ones (4) - MUST BE ACCEPTED
    [InlineData("9999")]    // Repeated nines (4) - MUST BE ACCEPTED
    [InlineData("00000")]   // Repeated zeros (5) - MUST BE ACCEPTED
    [InlineData("77777")]   // Repeated sevens (5) - MUST BE ACCEPTED
    [InlineData("999999")]  // Repeated nines (6) - MUST BE ACCEPTED
    public void NormalizeAndValidatePin_RepeatedDigitsPin_ReturnsNormalizedString(string repeatedPin)
    {
        var result = _pinService.NormalizeAndValidatePin(repeatedPin);
        Assert.Equal(repeatedPin, result);
    }

    [Theory]
    [InlineData("1234")]    // 4-digit ascending - MUST BE ACCEPTED
    [InlineData("4321")]    // 4-digit descending - MUST BE ACCEPTED
    [InlineData("0123")]    // 4-digit ascending with zero - MUST BE ACCEPTED
    [InlineData("3210")]    // 4-digit descending to zero - MUST BE ACCEPTED
    [InlineData("12345")]   // 5-digit ascending - MUST BE ACCEPTED
    [InlineData("54321")]   // 5-digit descending - MUST BE ACCEPTED
    [InlineData("123456")]  // 6-digit ascending - MUST BE ACCEPTED
    [InlineData("654321")]  // 6-digit descending - MUST BE ACCEPTED
    public void NormalizeAndValidatePin_SequentialPin_ReturnsNormalizedString(string sequentialPin)
    {
        var result = _pinService.NormalizeAndValidatePin(sequentialPin);
        Assert.Equal(sequentialPin, result);
    }

    [Theory]
    [InlineData("1212")]    // 4-digit repeated pair - MUST BE ACCEPTED
    [InlineData("6969")]    // 4-digit repeated pair - MUST BE ACCEPTED
    [InlineData("2580")]    // Keyboard pattern - MUST BE ACCEPTED
    [InlineData("987654")]  // 6-digit descending - MUST BE ACCEPTED
    [InlineData("000123")]  // 6-digit leading zeros + sequence - MUST BE ACCEPTED
    [InlineData("121212")]  // 6-digit repeated pair - MUST BE ACCEPTED
    [InlineData("123123")]  // 6-digit repeated triplet - MUST BE ACCEPTED
    public void NormalizeAndValidatePin_PatternsAndKeyboardCombinations_ReturnsNormalizedString(string patternPin)
    {
        var result = _pinService.NormalizeAndValidatePin(patternPin);
        Assert.Equal(patternPin, result);
    }

    [Theory]
    [InlineData("4060")]    // 4 digits
    [InlineData("08491")]   // 5 digits
    [InlineData("592814")]  // 6 digits
    [InlineData("123456")]  // Pre-enrolled / legacy PIN verification compatibility
    public void VerifyPin_ValidOrLegacyPin_VerifiesSuccessfully(string pin)
    {
        var (hash, salt, pepperVersion) = _pinService.HashPin(pin);
        var isValid = _pinService.VerifyPin(pin, hash, salt, pepperVersion);
        Assert.True(isValid);
    }

    [Fact]
    public void HashPin_And_VerifyPin_ValidPin_ReturnsTrue()
    {
        var pin = "4060";
        var (hash, salt, pepperVersion) = _pinService.HashPin(pin);

        Assert.NotEmpty(hash);
        Assert.NotEmpty(salt);
        Assert.Equal("v1", pepperVersion);

        var isValid = _pinService.VerifyPin(pin, hash, salt, pepperVersion);
        Assert.True(isValid);
    }

    [Fact]
    public void VerifyPin_IncorrectPin_ReturnsFalse()
    {
        var pin = "4060";
        var (hash, salt, pepperVersion) = _pinService.HashPin(pin);

        var isValid = _pinService.VerifyPin("4061", hash, salt, pepperVersion);
        Assert.False(isValid);
    }

    [Fact]
    public void Production_MissingPepper_ThrowsPepperProviderUnavailableException()
    {
        var prodEnv = Substitute.For<IHostEnvironment>();
        prodEnv.EnvironmentName.Returns(Environments.Production);

        var emptyConfig = Substitute.For<IConfiguration>();
        var prodPinService = new PersonalPinService(emptyConfig, prodEnv);

        Assert.Throws<PepperProviderUnavailableException>(() => prodPinService.HashPin("4060"));
    }

    [Fact]
    public void TenantMembership_PinLockout_After5FailedAttempts_LocksFor15Minutes()
    {
        var tenantId = Guid.NewGuid();
        var membership = new TenantMembership(tenantId, 10, StoreRoles.Cashier, MembershipStatus.PendingPinEnrollment);

        var (hash, salt, pepper) = _pinService.HashPin("4060");
        membership.EnrollPin(hash, salt, "SHA512", 220000, pepper);

        Assert.Equal(MembershipStatus.Active, membership.Status);
        Assert.True(membership.IsActive);
        Assert.Equal(0, membership.FailedPinAttempts);
        Assert.Null(membership.LockoutEndUtc);

        var now = DateTime.UtcNow;

        // 4 failed attempts: not locked out yet
        for (int i = 1; i <= 4; i++)
        {
            membership.RecordFailedPinAttempt(now);
            Assert.False(membership.IsLockedOut(now));
            Assert.Equal(i, membership.FailedPinAttempts);
        }

        // 5th failed attempt: triggers 15 minute lockout
        membership.RecordFailedPinAttempt(now);
        Assert.True(membership.IsLockedOut(now));
        Assert.NotNull(membership.LockoutEndUtc);
        Assert.True(membership.LockoutEndUtc > now);

        // After 16 minutes: lockout expired
        var future = now.AddMinutes(16);
        Assert.False(membership.IsLockedOut(future));

        // Successful PIN verification resets counter
        membership.ResetFailedPinAttempts();
        Assert.Equal(0, membership.FailedPinAttempts);
        Assert.Null(membership.LockoutEndUtc);
    }

    [Fact]
    public void RecordFailedPinAttempt_WhenLockoutExpired_ResetsCounterToOneInsteadOfRelocking()
    {
        var tenantId = Guid.NewGuid();
        var membership = new TenantMembership(tenantId, 10, StoreRoles.Cashier, MembershipStatus.PendingPinEnrollment);
        var (hash, salt, pepper) = _pinService.HashPin("4060");
        membership.EnrollPin(hash, salt, "SHA512", 220000, pepper, pinLength: 4);

        var now = DateTime.UtcNow;
        for (int i = 0; i < 5; i++)
        {
            membership.RecordFailedPinAttempt(now);
        }

        Assert.True(membership.IsLockedOut(now));
        Assert.Equal(5, membership.FailedPinAttempts);

        // 16 minutes later, lockout has expired
        var future = now.AddMinutes(16);
        Assert.False(membership.IsLockedOut(future));

        // One wrong PIN attempt after expiration should reset counter to 0 before incrementing to 1 (NOT 6 and NOT re-locking)
        membership.RecordFailedPinAttempt(future);
        Assert.Equal(1, membership.FailedPinAttempts);
        Assert.False(membership.IsLockedOut(future));
        Assert.Null(membership.LockoutEndUtc);
    }

    [Fact]
    public void EnrollPin_WithPinLength_StoresExactPinLength()
    {
        var tenantId = Guid.NewGuid();
        var membership = new TenantMembership(tenantId, 10, StoreRoles.Cashier, MembershipStatus.PendingPinEnrollment);
        var (hash, salt, pepper) = _pinService.HashPin("12345");
        membership.EnrollPin(hash, salt, "SHA512", 220000, pepper, pinLength: 5);

        Assert.Equal((byte)5, membership.PinLength);
    }

    [Fact]
    public void UpdatePinLengthIfNull_WhenNull_UpdatesPinLength()
    {
        var tenantId = Guid.NewGuid();
        var membership = new TenantMembership(tenantId, 10, StoreRoles.Cashier, MembershipStatus.PendingPinEnrollment);
        var (hash, salt, pepper) = _pinService.HashPin("4060");
        membership.EnrollPin(hash, salt, "SHA512", 220000, pepper, pinLength: null); // Legacy

        Assert.Null(membership.PinLength);

        membership.UpdatePinLengthIfNull(4);
        Assert.Equal((byte)4, membership.PinLength);

        // Subsequent update does not overwrite existing length
        membership.UpdatePinLengthIfNull(6);
        Assert.Equal((byte)4, membership.PinLength);
    }

    [Fact]
    public async Task ConcurrentFailedPinAttempts_PreservesLockoutThreshold()
    {
        var tenantId = Guid.NewGuid();
        var membership = new TenantMembership(tenantId, 10, StoreRoles.Cashier, MembershipStatus.PendingPinEnrollment);
        var (hash, salt, pepper) = _pinService.HashPin("4060");
        membership.EnrollPin(hash, salt, "SHA512", 220000, pepper, pinLength: 4);

        var now = DateTime.UtcNow;

        // Simulate 10 parallel/concurrent failed attempts
        var tasks = Enumerable.Range(0, 10).Select(_ => Task.Run(() =>
        {
            lock (membership)
            {
                membership.RecordFailedPinAttempt(now);
            }
        }));

        await Task.WhenAll(tasks);

        // Threshold of 5 failed attempts is preserved, membership is guaranteed locked out
        Assert.True(membership.FailedPinAttempts >= 5);
        Assert.True(membership.IsLockedOut(now));
        Assert.NotNull(membership.LockoutEndUtc);
        Assert.True(membership.LockoutEndUtc > now);
    }
}
