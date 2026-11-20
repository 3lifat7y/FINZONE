using FluentAssertions;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using Xunit;

namespace PosSystem.UnitTests.Domain;

public class SystemAuthSettingTests
{
    [Fact]
    public void SetPinHash_WithValidHash_ShouldSetHashAndTimestamp()
    {
        var auth = new SystemAuthSetting("initial_hash");
        auth.Id.Should().Be(SystemAuthSetting.SingletonId);
        auth.PinHash.Should().Be("initial_hash");

        var newTime = DateTime.UtcNow.AddMinutes(5);
        auth.SetPinHash("updated_hash", newTime);

        auth.PinHash.Should().Be("updated_hash");
        auth.PinLastChangedAtUtc.Should().Be(newTime);
    }

    [Theory]
    [InlineData(1)]
    [InlineData(10)]
    [InlineData(60)]
    [InlineData(180)]
    public void SetAutoLockTimeoutMinutes_WithValidRange_ShouldUpdateTimeout(int minutes)
    {
        var auth = new SystemAuthSetting("valid_hash");
        auth.AutoLockTimeoutMinutes.Should().Be(10); // default

        auth.SetAutoLockTimeoutMinutes(minutes);
        auth.AutoLockTimeoutMinutes.Should().Be(minutes);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(181)]
    public void SetAutoLockTimeoutMinutes_WithOutOfRange_ShouldThrowException(int minutes)
    {
        var auth = new SystemAuthSetting("valid_hash");
        var act = () => auth.SetAutoLockTimeoutMinutes(minutes);

        act.Should().Throw<BusinessRuleValidationException>()
            .WithMessage("*Auto lock duration must be between 1 and 180 minutes*");
    }

    [Fact]
    public void AppUser_WithAdminRole_ShouldSucceed()
    {
        var user = new AppUser("admin_test", "hashed_pass", Roles.Admin);
        user.Role.Should().Be(Roles.Admin);
        user.IsActive.Should().BeTrue();
    }

    [Fact]
    public void AppUser_WithUnsupportedRole_ShouldThrowBusinessRuleValidationException()
    {
        var act = () => new AppUser("cashier_test", "hashed_pass", "Cashier");

        act.Should().Throw<BusinessRuleValidationException>()
            .WithMessage("*Role 'Cashier' is not supported*");
    }
}
