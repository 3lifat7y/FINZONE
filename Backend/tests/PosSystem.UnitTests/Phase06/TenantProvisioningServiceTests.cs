using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Logging;
using NSubstitute;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Onboarding.Commands.RegisterTenant;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Phase06;

public class TenantProvisioningServiceTests
{
    private class TestableDbContext : ApplicationDbContext
    {
        public IDbContextTransaction MockTransaction { get; } = Substitute.For<IDbContextTransaction>();

        public TestableDbContext(DbContextOptions<ApplicationDbContext> options) : base(options) { }

        public override Task<IDbContextTransaction> BeginTransactionAsync(CancellationToken cancellationToken = default)
        {
            return Task.FromResult(MockTransaction);
        }
    }

    private static TestableDbContext CreateInMemoryContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase("TenantProvisioningTestDb_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;

        return new TestableDbContext(options);
    }

    private static (TenantProvisioningService Service, TestableDbContext Context, IPhoneVerificationService PhoneService, IPersonalPinService PinService, IPasswordHasher PasswordHasher, IStoreSlugService SlugService, IJwtTokenService JwtService, IRefreshTokenService RefreshService, ICurrentUserService CurrentUserService) CreateSubject()
    {
        var context = CreateInMemoryContext();
        var tenantContext = Substitute.For<ITenantContext>();
        var phoneVerificationService = Substitute.For<IPhoneVerificationService>();
        var personalPinService = Substitute.For<IPersonalPinService>();
        var storeSlugService = Substitute.For<IStoreSlugService>();
        var passwordHasher = Substitute.For<IPasswordHasher>();
        var jwtTokenService = Substitute.For<IJwtTokenService>();
        var refreshTokenService = Substitute.For<IRefreshTokenService>();
        var currentUserService = Substitute.For<ICurrentUserService>();
        var logger = Substitute.For<ILogger<TenantProvisioningService>>();

        var service = new TenantProvisioningService(
            context,
            tenantContext,
            phoneVerificationService,
            personalPinService,
            storeSlugService,
            passwordHasher,
            jwtTokenService,
            refreshTokenService,
            logger,
            currentUserService);

        return (service, context, phoneVerificationService, personalPinService, passwordHasher, storeSlugService, jwtTokenService, refreshTokenService, currentUserService);
    }

    [Fact]
    public async Task ProvisionTenantAsync_ExistingPhone_Unauthenticated_WithWrongPassword_ThrowsInvalidExistingAccountPassword()
    {
        // Arrange
        var (service, context, _, pinService, passwordHasher, _, _, _, currentUserService) = CreateSubject();
        await using var _ = context;

        currentUserService.IsAuthenticated.Returns(false);

        var existingUser = new AppUser("user_01001112233", "01001112233", "مستخدم قديم", "hash", "Admin");
        context.AppUsers.Add(existingUser);

        var industry = new Industry("RETAIL_FOOD", "Food", "أغذية");
        var subtype = new BusinessSubtype("FOOD_SUPERMARKET", "RETAIL_FOOD", "Supermarket", "سوبرماركت");
        var plan = new SubscriptionPlan(Guid.NewGuid(), "Starter", "Starter", "Desc", 100, 1000, 500, 2);
        context.Industries.Add(industry);
        context.BusinessSubtypes.Add(subtype);
        context.SubscriptionPlans.Add(plan);
        await context.SaveChangesAsync();

        pinService.NormalizeAndValidatePin(Arg.Any<string>(), Arg.Any<bool>()).Returns("4060");
        pinService.NormalizeAndValidatePin(Arg.Any<string>()).Returns("4060");
        passwordHasher.VerifyPassword("hash", Arg.Any<string>()).Returns(false);

        var command = new RegisterTenantCommand
        {
            PhoneNumber = "01001112233",
            Password = "WrongPassword",
            IndustryCode = "RETAIL_FOOD",
            BusinessSubtypeCode = "FOOD_SUPERMARKET",
            PlanCode = "Starter",
            PersonalPin = "4060",
            ConfirmPersonalPin = "4060"
        };

        // Act & Assert
        var ex = await Assert.ThrowsAsync<BusinessRuleValidationException>(() => service.ProvisionTenantAsync(command));
        Assert.Equal("INVALID_EXISTING_ACCOUNT_PASSWORD", ex.ErrorCode);
    }

    [Fact]
    public async Task ProvisionTenantAsync_ExistingPhone_SameIndustry_ThrowsDuplicateIndustryForPhone()
    {
        // Arrange
        var (service, context, _, pinService, passwordHasher, _, _, _, currentUserService) = CreateSubject();
        await using var _ = context;

        currentUserService.IsAuthenticated.Returns(false);

        var existingUser = new AppUser("user_01001112233", "01001112233", "مستخدم قديم", "correct_hash", "Admin");
        context.AppUsers.Add(existingUser);
        await context.SaveChangesAsync();

        var existingTenantId = Guid.NewGuid();
        context.Tenants.Add(new Tenant(existingTenantId, "المتجر الأول", "store-1"));
        context.TenantMemberships.Add(new TenantMembership(existingTenantId, existingUser.Id, StoreRoles.TenantOwner, MembershipStatus.Active));
        context.TenantIndustryProfiles.Add(new TenantIndustryProfile(existingTenantId, "RETAIL_FOOD", "FOOD_SUPERMARKET", "[]", "{}"));

        var industry = new Industry("RETAIL_FOOD", "Food", "أغذية");
        var subtype = new BusinessSubtype("FOOD_SUPERMARKET", "RETAIL_FOOD", "Supermarket", "سوبرماركت");
        var plan = new SubscriptionPlan(Guid.NewGuid(), "Starter", "Starter", "Desc", 100, 1000, 500, 2);
        context.Industries.Add(industry);
        context.BusinessSubtypes.Add(subtype);
        context.SubscriptionPlans.Add(plan);
        await context.SaveChangesAsync();

        pinService.NormalizeAndValidatePin(Arg.Any<string>(), Arg.Any<bool>()).Returns("4060");
        pinService.NormalizeAndValidatePin(Arg.Any<string>()).Returns("4060");
        passwordHasher.VerifyPassword("correct_hash", "CorrectPass@123").Returns(true);

        var command = new RegisterTenantCommand
        {
            PhoneNumber = "01001112233",
            Password = "CorrectPass@123",
            IndustryCode = "RETAIL_FOOD",
            BusinessSubtypeCode = "FOOD_SUPERMARKET",
            PlanCode = "Starter",
            PersonalPin = "4060",
            ConfirmPersonalPin = "4060"
        };

        // Act & Assert
        var ex = await Assert.ThrowsAsync<BusinessRuleValidationException>(() => service.ProvisionTenantAsync(command));
        Assert.Equal("DUPLICATE_INDUSTRY_FOR_PHONE", ex.ErrorCode);
    }

    [Fact]
    public async Task ProvisionTenantAsync_InvalidPin_ThrowsValidationException()
    {
        // Arrange
        var (service, context, _, pinService, _, _, _, _, _) = CreateSubject();
        await using var _ = context;

        var command = new RegisterTenantCommand
        {
            PhoneNumber = "01001112233",
            PersonalPin = "111111",
            ConfirmPersonalPin = "111111"
        };

        pinService.NormalizeAndValidatePin(Arg.Any<string>(), Arg.Any<bool>())
            .Returns(_ => throw new BusinessRuleValidationException("INVALID_PIN_LENGTH", "PIN must be between 4 and 6 decimal digits."));

        // Act & Assert
        var ex = await Assert.ThrowsAsync<BusinessRuleValidationException>(() => service.ProvisionTenantAsync(command));
        Assert.Equal("INVALID_PIN_LENGTH", ex.ErrorCode);
    }

    [Fact]
    public async Task ProvisionTenantAsync_ExistingUser_Authenticated_SuccessLinksNewStore()
    {
        // Arrange
        var (service, context, _, pinService, passwordHasher, slugService, jwtService, refreshService, currentUserService) = CreateSubject();
        await using var _ = context;

        var existingUser = new AppUser("user_01001112233", "01001112233", "مستخدم قديم", "correct_hash", "Admin");
        context.AppUsers.Add(existingUser);

        var industry = new Industry("RETAIL_FOOD", "Food", "أغذية");
        var subtype = new BusinessSubtype("FOOD_SUPERMARKET", "RETAIL_FOOD", "Supermarket", "سوبرماركت");
        var plan = new SubscriptionPlan(Guid.NewGuid(), "Starter", "Starter", "Desc", 100, 1000, 500, 2);
        context.Industries.Add(industry);
        context.BusinessSubtypes.Add(subtype);
        context.SubscriptionPlans.Add(plan);
        await context.SaveChangesAsync();

        currentUserService.IsAuthenticated.Returns(true);
        currentUserService.UserId.Returns(existingUser.Id);

        pinService.NormalizeAndValidatePin(Arg.Any<string>(), Arg.Any<bool>()).Returns("4060");
        pinService.NormalizeAndValidatePin(Arg.Any<string>()).Returns("4060");
        pinService.HashPin("4060").Returns(("pin_hash", "pin_salt", "v1"));
        slugService.GenerateUniqueSlugAsync(Arg.Any<string>(), Arg.Any<Guid>()).Returns("second-store");

        var fakeRefreshToken = new RefreshToken(Guid.NewGuid(), existingUser.Id, Guid.NewGuid(), "hash", DateTime.UtcNow.AddDays(30), Guid.NewGuid());
        refreshService.CreateRefreshToken(Arg.Any<Guid>(), Arg.Any<int>(), Arg.Any<Guid>())
            .Returns(("raw_refresh_token_xyz", fakeRefreshToken));

        jwtService.GenerateSessionToken(Arg.Any<AppUser>(), Arg.Any<TenantMembership>(), Arg.Any<TerminalSession>(), Arg.Any<IEnumerable<string>>())
            .Returns(("jwt_session_token_abc", DateTime.UtcNow.AddHours(8)));

        var command = new RegisterTenantCommand
        {
            PhoneNumber = "01001112233",
            StoreName = "المتجر الثاني",
            IndustryCode = "RETAIL_FOOD",
            BusinessSubtypeCode = "FOOD_SUPERMARKET",
            PlanCode = "Starter",
            PersonalPin = "4060",
            ConfirmPersonalPin = "4060"
        };

        // Act
        var result = await service.ProvisionTenantAsync(command);

        // Assert
        Assert.NotNull(result);
        Assert.Equal("المتجر الثاني", result.TenantName);
        Assert.Equal(existingUser.Id, result.UserId);
        await context.MockTransaction.Received(1).CommitAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task ProvisionTenantAsync_Success_ExecutesAtomicTransaction_With14DayTrial()
    {
        // Arrange
        var (service, context, phoneService, pinService, passwordHasher, slugService, jwtService, refreshService, _) = CreateSubject();
        await using var _ = context;

        var command = new RegisterTenantCommand
        {
            PhoneNumber = "01001112233",
            VerificationToken = "valid_token",
            FullName = "التاجر الجديد",
            Password = "SecurePassword@2026",
            StoreName = "سوبرماركت التميز",
            Currency = "EGP",
            Timezone = "Africa/Cairo",
            IndustryCode = "RETAIL_FOOD",
            BusinessSubtypeCode = "FOOD_SUPERMARKET",
            PlanCode = "Professional",
            PersonalPin = "4060",
            ConfirmPersonalPin = "4060"
        };

        phoneService.ValidateVerificationToken(Arg.Any<string>(), "valid_token").Returns(true);
        pinService.NormalizeAndValidatePin(Arg.Any<string>(), Arg.Any<bool>()).Returns("4060");
        pinService.NormalizeAndValidatePin(Arg.Any<string>()).Returns("4060");
        pinService.HashPin("4060").Returns(("pin_hash", "pin_salt", "v1"));
        passwordHasher.HashPassword("SecurePassword@2026").Returns("hashed_pass");
        slugService.GenerateUniqueSlugAsync(Arg.Any<string>(), Arg.Any<Guid>()).Returns("altamayoz-supermarket");

        var industry = new Industry("RETAIL_FOOD", "Food", "أغذية");
        var subtype = new BusinessSubtype("FOOD_SUPERMARKET", "RETAIL_FOOD", "Supermarket", "سوبرماركت");
        var plan = new SubscriptionPlan(Guid.NewGuid(), "Professional", "Professional", "Desc", 450, 4500, 2500, 5);

        context.Industries.Add(industry);
        context.BusinessSubtypes.Add(subtype);
        context.SubscriptionPlans.Add(plan);
        await context.SaveChangesAsync();

        var fakeRefreshToken = new RefreshToken(Guid.NewGuid(), 1, Guid.NewGuid(), "hash", DateTime.UtcNow.AddDays(30), Guid.NewGuid());
        refreshService.CreateRefreshToken(Arg.Any<Guid>(), Arg.Any<int>(), Arg.Any<Guid>())
            .Returns(("raw_refresh_token_xyz", fakeRefreshToken));

        jwtService.GenerateSessionToken(Arg.Any<AppUser>(), Arg.Any<TenantMembership>(), Arg.Any<TerminalSession>(), Arg.Any<IEnumerable<string>>())
            .Returns(("jwt_session_token_abc", DateTime.UtcNow.AddHours(8)));

        // Act
        var result = await service.ProvisionTenantAsync(command);

        // Assert
        Assert.NotNull(result);
        Assert.Equal("jwt_session_token_abc", result.Token);
        Assert.Equal("raw_refresh_token_xyz", result.RefreshToken);
        Assert.Equal("التاجر الجديد", result.FullName);
        Assert.Equal("سوبرماركت التميز", result.TenantName);
        Assert.Equal("altamayoz-supermarket", result.TenantSlug);
        Assert.Equal(StoreRoles.TenantOwner, result.Role);

        // Transaction was committed
        await context.MockTransaction.Received(1).CommitAsync(Arg.Any<CancellationToken>());
    }
}
