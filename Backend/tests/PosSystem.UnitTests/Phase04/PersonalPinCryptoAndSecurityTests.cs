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
        var input = "592814";
        var result = _pinService.NormalizeAndValidatePin(input);
        Assert.Equal("592814", result);
    }

    [Fact]
    public void NormalizeAndValidatePin_EasternArabicNumerals_NormalizesToAscii()
    {
        // ٥٩٢٨١٤ = 592814
        var input = "٥٩٢٨١٤";
        var result = _pinService.NormalizeAndValidatePin(input);
        Assert.Equal("592814", result);
    }

    [Fact]
    public void NormalizeAndValidatePin_PersianArabicIndicNumerals_NormalizesToAscii()
    {
        // ۵۹۲۸۱۴ = 592814
        var input = "۵۹۲۸۱۴";
        var result = _pinService.NormalizeAndValidatePin(input);
        Assert.Equal("592814", result);
    }

    [Theory]
    [InlineData("12345")] // 5 digits
    [InlineData("1234567")] // 7 digits
    [InlineData("")]
    public void NormalizeAndValidatePin_InvalidLength_ThrowsBusinessRuleValidationException(string pin)
    {
        Assert.Throws<BusinessRuleValidationException>(() => _pinService.NormalizeAndValidatePin(pin));
    }

    [Theory]
    [InlineData("12 456")]
    [InlineData(" 123456")]
    [InlineData("123456 ")]
    public void NormalizeAndValidatePin_WithWhitespace_ThrowsBusinessRuleValidationException(string pin)
    {
        Assert.Throws<BusinessRuleValidationException>(() => _pinService.NormalizeAndValidatePin(pin));
    }

    [Theory]
    [InlineData("123456")] // Sequential ascending
    [InlineData("654321")] // Sequential descending
    [InlineData("111111")] // Repeated digit
    [InlineData("000000")] // Repeated digit
    [InlineData("999999")] // Repeated digit
    public void NormalizeAndValidatePin_TrivialAntiPatterns_ThrowsBusinessRuleValidationException(string trivialPin)
    {
        var ex = Assert.Throws<BusinessRuleValidationException>(() => _pinService.NormalizeAndValidatePin(trivialPin));
        Assert.StartsWith("WEAK_PIN_", ex.ErrorCode);
    }

    [Fact]
    public void HashPin_And_VerifyPin_ValidPin_ReturnsTrue()
    {
        var pin = "592814";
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
        var pin = "592814";
        var (hash, salt, pepperVersion) = _pinService.HashPin(pin);

        var isValid = _pinService.VerifyPin("592815", hash, salt, pepperVersion);
        Assert.False(isValid);
    }

    [Fact]
    public void Production_MissingPepper_ThrowsPepperProviderUnavailableException()
    {
        var prodEnv = Substitute.For<IHostEnvironment>();
        prodEnv.EnvironmentName.Returns(Environments.Production);

        var emptyConfig = Substitute.For<IConfiguration>();
        var prodPinService = new PersonalPinService(emptyConfig, prodEnv);

        Assert.Throws<PepperProviderUnavailableException>(() => prodPinService.HashPin("592814"));
    }

    [Fact]
    public void TenantMembership_PinLockout_After5FailedAttempts_LocksFor15Minutes()
    {
        var tenantId = Guid.NewGuid();
        var membership = new TenantMembership(tenantId, 10, StoreRoles.Cashier, MembershipStatus.PendingPinEnrollment);

        var (hash, salt, pepper) = _pinService.HashPin("592814");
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
}
