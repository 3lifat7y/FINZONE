using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using NSubstitute;
using PosSystem.Domain.Entities;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Phase06;

public class PhoneVerificationServiceTests
{
    private static ApplicationDbContext CreateInMemoryContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase("PhoneVerificationTestDb_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;

        return new ApplicationDbContext(options);
    }

    private static (PhoneVerificationService Service, ApplicationDbContext Context) CreateTestSubject()
    {
        var context = CreateInMemoryContext();
        var env = Substitute.For<IHostEnvironment>();
        var config = Substitute.For<IConfiguration>();
        var logger = Substitute.For<ILogger<PhoneVerificationService>>();

        env.EnvironmentName.Returns(Environments.Development);
        config["JWT_SECRET_KEY"].Returns("testing_secret_key_32_bytes_long_phase06_otp!");

        var service = new PhoneVerificationService(context, env, config, logger);
        return (service, context);
    }

    [Fact]
    public async Task RequestVerificationCodeAsync_DevEnvironment_ReturnsUniformResponse()
    {
        // Arrange
        var (service, context) = CreateTestSubject();
        await using var _ = context;

        // Act
        var phone = "01009998877";
        var result = await service.RequestVerificationCodeAsync(phone, "127.0.0.1");

        // Assert
        Assert.True(result.Success);
        Assert.Equal(300, result.ExpiresInSeconds);
        Assert.Equal(60, result.CooldownSeconds);
        Assert.Contains("تم إرسال رمز التحقق", result.Message);
    }

    [Fact]
    public async Task RequestVerificationCodeAsync_ConsecutiveRequests_EnforcesCooldown()
    {
        // Arrange
        var (service, context) = CreateTestSubject();
        await using var _ = context;

        var phone = "01009998866";
        await service.RequestVerificationCodeAsync(phone, "127.0.0.1");

        // Act - Immediate second request
        var secondResult = await service.RequestVerificationCodeAsync(phone, "127.0.0.1");

        // Assert
        Assert.False(secondResult.Success);
        Assert.Equal("OTP_COOLDOWN_ACTIVE", secondResult.ErrorCode);
        Assert.True(secondResult.CooldownSeconds > 0);
    }

    [Fact]
    public async Task VerifyCodeAsync_ValidCode_BurnsOtp_And_IssuesToken()
    {
        // Arrange
        var (service, context) = CreateTestSubject();
        await using var _ = context;

        var phone = "01001112233";
        await service.RequestVerificationCodeAsync(phone, "127.0.0.1");

        // Act (Dev mock OTP: 123456)
        var result = await service.VerifyCodeAsync(phone, "123456");

        // Assert
        Assert.True(result.Success);
        Assert.NotNull(result.VerificationToken);
        Assert.False(result.AccountExists);

        // Verify OTP is burned (cannot verify again)
        var secondVerify = await service.VerifyCodeAsync(phone, "123456");
        Assert.False(secondVerify.Success);
    }

    [Fact]
    public async Task VerifyCodeAsync_ExistingAccount_DisclosesAccountOnlyAfterOtp()
    {
        // Arrange
        var (service, context) = CreateTestSubject();
        await using var _ = context;

        var phone = "01005554433";
        await service.RequestVerificationCodeAsync(phone, "127.0.0.1");

        var existingUser = new AppUser("user_existing", phone, "أحمد محمد", "hash_pw", "Admin");
        context.AppUsers.Add(existingUser);
        await context.SaveChangesAsync();

        // Act
        var result = await service.VerifyCodeAsync(phone, "123456");

        // Assert
        Assert.True(result.Success);
        Assert.True(result.AccountExists);
        Assert.Equal("أحمد محمد", result.ExistingUserName);
        Assert.NotNull(result.VerificationToken);
    }

    [Fact]
    public async Task VerifyCodeAsync_FiveFailedAttempts_BurnsOtp()
    {
        // Arrange
        var (service, context) = CreateTestSubject();
        await using var _ = context;

        var phone = "01007778899";
        await service.RequestVerificationCodeAsync(phone, "127.0.0.1");

        // 4 failed attempts
        for (int i = 0; i < 4; i++)
        {
            var res = await service.VerifyCodeAsync(phone, "999999");
            Assert.False(res.Success);
            Assert.Equal("INVALID_CODE", res.ErrorCode);
        }

        // 5th failed attempt burns code
        var fifthRes = await service.VerifyCodeAsync(phone, "999999");
        Assert.False(fifthRes.Success);
        Assert.Equal("MAX_ATTEMPTS_EXCEEDED", fifthRes.ErrorCode);

        // Even correct code is now rejected
        var afterRes = await service.VerifyCodeAsync(phone, "123456");
        Assert.False(afterRes.Success);
    }

    [Fact]
    public async Task ValidateAndConsumeVerificationToken_EnsuresSingleUse()
    {
        // Arrange
        var (service, context) = CreateTestSubject();
        await using var _ = context;

        var phone = "01004443322";
        await service.RequestVerificationCodeAsync(phone, "127.0.0.1");

        var verifyResult = await service.VerifyCodeAsync(phone, "123456");
        var token = verifyResult.VerificationToken!;

        // Act & Assert 1: Token is valid initially
        Assert.True(service.ValidateVerificationToken(phone, token));

        // Act & Assert 2: Different phone returns false
        Assert.False(service.ValidateVerificationToken("01009999999", token));

        // Act & Assert 3: Consume token
        service.ConsumeVerificationToken(token);
        Assert.False(service.ValidateVerificationToken(phone, token));
    }

    [Fact]
    public async Task RequestVerificationCodeAsync_ProductionEnvironment_NeverUsesMockOtp()
    {
        // Arrange
        var context = CreateInMemoryContext();
        await using var _ = context;
        var env = Substitute.For<IHostEnvironment>();
        var config = Substitute.For<IConfiguration>();
        var logger = Substitute.For<ILogger<PhoneVerificationService>>();

        env.EnvironmentName.Returns(Environments.Production);
        config["JWT_SECRET_KEY"].Returns("testing_secret_key_32_bytes_long_phase06_otp!");

        var service = new PhoneVerificationService(context, env, config, logger);

        var phone = "01009876543";
        var requestResult = await service.RequestVerificationCodeAsync(phone, "127.0.0.1");
        Assert.True(requestResult.Success);

        // Act: Attempting with dev mock code 123456 in Production must fail
        var verifyResult = await service.VerifyCodeAsync(phone, "123456");

        // Assert: 123456 is not the code in Production (unless random happened to be 123456 which is 1 in 900,000)
        Assert.False(verifyResult.Success);
        Assert.Equal("INVALID_CODE", verifyResult.ErrorCode);
    }
}
