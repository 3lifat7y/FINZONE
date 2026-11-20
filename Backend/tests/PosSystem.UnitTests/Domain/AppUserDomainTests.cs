using FluentAssertions;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.UnitTests.Domain;

public class AppUserDomainTests
{
    [Fact]
    public void AppUser_WithValidDetails_ShouldInitializeCorrectly()
    {
        var user = new AppUser("unes_admin", "01004799796", "المدير العام", "hashed_pass_123", Roles.Admin);

        user.Username.Should().Be("unes_admin");
        user.PhoneNumber.Should().Be("01004799796");
        user.FullName.Should().Be("المدير العام");
        user.PasswordHash.Should().Be("hashed_pass_123");
        user.Role.Should().Be(Roles.Admin);
        user.IsActive.Should().BeTrue();
        user.SectionPermissions.Should().BeEmpty();
    }

    [Theory]
    [InlineData("+201004799796", "01004799796")]
    [InlineData("00201004799796", "01004799796")]
    [InlineData("0100 479 9796", "01004799796")]
    [InlineData("0100-479-9796", "01004799796")]
    public void NormalizePhoneNumber_ShouldStandardizeEgyptianFormats(string raw, string expected)
    {
        var normalized = AppUser.NormalizePhoneNumber(raw);
        normalized.Should().Be(expected);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public void AppUser_WithEmptyPhone_ShouldThrowBusinessRuleValidationException(string invalidPhone)
    {
        var act = () => new AppUser("cashier1", invalidPhone, "كاشير تجريبي", "hash", Roles.User);
        act.Should().Throw<BusinessRuleValidationException>()
            .WithMessage("*Phone number is required*");
    }

    [Fact]
    public void AppUser_WithUserRole_ShouldSucceed()
    {
        var user = new AppUser("cashier1", "01123456789", "أحمد كاشير", "hash", Roles.User);
        user.Role.Should().Be(Roles.User);
    }

    [Fact]
    public void AppUser_ActivateAndDeactivate_ShouldUpdateStatus()
    {
        var user = new AppUser("cashier1", "01123456789", "أحمد كاشير", "hash", Roles.User);
        user.Deactivate();
        user.IsActive.Should().BeFalse();

        user.Activate();
        user.IsActive.Should().BeTrue();
    }

    [Fact]
    public void AppUser_UpdateProfile_ShouldUpdateFields()
    {
        var user = new AppUser("cashier1", "01123456789", "أحمد كاشير", "hash", Roles.User);
        user.UpdateProfile("أحمد محمود الجديد", "01234567890");

        user.FullName.Should().Be("أحمد محمود الجديد");
        user.PhoneNumber.Should().Be("01234567890");
    }

    [Fact]
    public void UserSectionPermission_WithValidSection_ShouldInitializeCorrectly()
    {
        var permission = new UserSectionPermission(10, Sections.Sales, DateTime.UtcNow, 1);

        permission.UserId.Should().Be(10);
        permission.SectionKey.Should().Be("Sales");
        permission.AssignedByUserId.Should().Be(1);
    }

    [Fact]
    public void UserSectionPermission_WithInvalidSection_ShouldThrowBusinessRuleValidationException()
    {
        var act = () => new UserSectionPermission(10, "NonExistentSection", DateTime.UtcNow);
        act.Should().Throw<BusinessRuleValidationException>()
            .WithMessage("*Section key 'NonExistentSection' is not supported*");
    }

    [Fact]
    public void PurchaseInvoice_ConfirmReceiving_WithReceiverId_ShouldRecordReceivedByUserId()
    {
        var invoice = new PurchaseInvoice("PUR-202611-001", 1, DateTime.UtcNow);
        invoice.AddItem(1, "Perfume A", 10, 100m);

        var now = DateTime.UtcNow;
        invoice.ConfirmReceiving(now, 5);

        invoice.Status.Should().Be(PurchaseInvoiceStatus.Received);
        invoice.ReceivedAtUtc.Should().Be(now);
        invoice.ReceivedByUserId.Should().Be(5);
    }
}
