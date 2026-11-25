using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Application.Features.Onboarding.Commands.RegisterTenant;
using PosSystem.Application.Features.Onboarding.Models;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Infrastructure.Services;

public class TenantProvisioningService : ITenantProvisioningService
{
    private readonly IApplicationDbContext _context;
    private readonly ITenantContext _tenantContext;
    private readonly IPhoneVerificationService _phoneVerificationService;
    private readonly IPersonalPinService _personalPinService;
    private readonly IStoreSlugService _storeSlugService;
    private readonly IPasswordHasher _passwordHasher;
    private readonly IJwtTokenService _jwtTokenService;
    private readonly IRefreshTokenService _refreshTokenService;
    private readonly ICurrentUserService? _currentUserService;
    private readonly ILogger<TenantProvisioningService> _logger;

    public TenantProvisioningService(
        IApplicationDbContext context,
        ITenantContext tenantContext,
        IPhoneVerificationService phoneVerificationService,
        IPersonalPinService personalPinService,
        IStoreSlugService storeSlugService,
        IPasswordHasher passwordHasher,
        IJwtTokenService jwtTokenService,
        IRefreshTokenService refreshTokenService,
        ILogger<TenantProvisioningService> logger,
        ICurrentUserService? currentUserService = null)
    {
        _context = context;
        _tenantContext = tenantContext;
        _phoneVerificationService = phoneVerificationService;
        _personalPinService = personalPinService;
        _storeSlugService = storeSlugService;
        _passwordHasher = passwordHasher;
        _jwtTokenService = jwtTokenService;
        _refreshTokenService = refreshTokenService;
        _logger = logger;
        _currentUserService = currentUserService;
    }

    public async Task<TenantProvisioningResultDto> ProvisionTenantAsync(RegisterTenantCommand command, CancellationToken ct = default)
    {
        // 1. Normalize phone number (OTP verification removed per approved public registration rule)
        var normalizedPhone = AppUser.NormalizePhoneNumber(command.PhoneNumber);

        // 2. Normalize and validate Personal PIN (4-6 digits)
        var normalizedPin = _personalPinService.NormalizeAndValidatePin(command.PersonalPin, enforceStrength: false);

        // 3. Validate Industry & Business Subtype exist and active
        var industry = await _context.Industries
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(i => i.Id == command.IndustryCode && i.IsActive, ct);

        if (industry == null)
        {
            throw new BusinessRuleValidationException("INVALID_INDUSTRY", $"قطاع النشاط التجاري '{command.IndustryCode}' غير موجود أو غير متاح.");
        }

        var subtype = await _context.BusinessSubtypes
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(s => s.Id == command.BusinessSubtypeCode && s.IndustryCode == command.IndustryCode && s.IsActive, ct);

        if (subtype == null)
        {
            throw new BusinessRuleValidationException("INVALID_SUBTYPE", $"النشاط الفرعي '{command.BusinessSubtypeCode}' غير متوافق مع قطاع النشاط المختار أو غير متاح.");
        }

        // 4. Validate Subscription Plan exists (Starter, Professional, Enterprise)
        var plan = await _context.SubscriptionPlans
            .IgnoreQueryFilters()
            .Include(p => p.Features)
            .FirstOrDefaultAsync(p => p.Code == command.PlanCode, ct);

        if (plan == null)
        {
            throw new EntityNotFoundException("SubscriptionPlan", command.PlanCode);
        }

        // 5. Handle User Account (New vs Existing Multi-store merchant)
        var existingUser = await _context.AppUsers
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(u => u.PhoneNumber == normalizedPhone, ct);

        AppUser user;
        bool isNewUser = false;

        if (existingUser != null)
        {
            var isAuthenticatedSameUser = _currentUserService != null &&
                                          _currentUserService.IsAuthenticated &&
                                          _currentUserService.UserId == existingUser.Id;

            if (!isAuthenticatedSameUser)
            {
                if (string.IsNullOrWhiteSpace(command.Password) ||
                    !_passwordHasher.VerifyPassword(existingUser.PasswordHash, command.Password))
                {
                    throw new BusinessRuleValidationException(
                        "INVALID_EXISTING_ACCOUNT_PASSWORD",
                        "رقم الهاتف مسجل بالفعل. يرجى إدخال كلمة المرور الصحيحة لحسابك لربط متجر جديد بنشاط مختلف.");
                }
            }

            // Ensure the same phone number cannot register two stores of the exact same industry
            var userTenantIds = await _context.TenantMemberships
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Where(m => m.UserId == existingUser.Id && (m.IsActive || m.Status == MembershipStatus.PendingPinEnrollment))
                .Select(m => m.TenantId)
                .ToListAsync(ct);

            if (userTenantIds.Count > 0)
            {
                var hasSameIndustry = await _context.TenantIndustryProfiles
                    .IgnoreQueryFilters()
                    .AsNoTracking()
                    .AnyAsync(p => userTenantIds.Contains(p.TenantId) && p.IndustryCode == command.IndustryCode, ct);

                if (hasSameIndustry)
                {
                    throw new BusinessRuleValidationException(
                        "DUPLICATE_INDUSTRY_FOR_PHONE",
                        $"رقم الهاتف مربوط بالفعل بمتجر مسجل في نشاط '{industry.NameAr}'. لا يمكن تسجيل متجرين من نفس النشاط على نفس رقم الهاتف.");
                }
            }

            if (!existingUser.IsActive)
            {
                existingUser.Activate();
            }

            user = existingUser;
        }
        else
        {
            // New user: validate password strength and create account
            if (string.IsNullOrWhiteSpace(command.Password) || command.Password.Length < 6)
            {
                throw new BusinessRuleValidationException("WEAK_PASSWORD", "كلمة المرور يجب ألا تقل عن 6 أحرف.");
            }

            var passwordHash = _passwordHasher.HashPassword(command.Password);
            var username = $"user_{normalizedPhone}";

            user = new AppUser(
                username: username,
                phoneNumber: normalizedPhone,
                fullName: command.FullName.Trim(),
                passwordHash: passwordHash,
                role: Roles.Admin);

            user.Activate();
            isNewUser = true;
        }

        var newTenantId = Guid.NewGuid();

        try
        {
            return await ExecuteProvisioningTransactionAsync(command, user, isNewUser, newTenantId, plan, subtype, normalizedPin, null, ct);
        }
        catch (DbUpdateException ex) when (IsSlugConstraintConflict(ex))
        {
            _logger.LogWarning("Slug collision detected during store creation for tenant {TenantId}. Retrying with deterministic fallback slug.", newTenantId);
            var fallbackSlug = _storeSlugService.GenerateFallbackSlug(newTenantId);
            return await ExecuteProvisioningTransactionAsync(command, user, isNewUser, newTenantId, plan, subtype, normalizedPin, fallbackSlug, ct);
        }
        catch (DbUpdateException ex) when (IsPhoneConstraintConflict(ex))
        {
            _logger.LogWarning(ex, "Duplicate phone number constraint violation for {PhoneNumber}.", normalizedPhone);
            throw new BusinessRuleValidationException("PHONE_ALREADY_REGISTERED", "رقم الهاتف مسجل بالفعل. يرجى تسجيل الدخول إلى حسابك.");
        }
    }

    private async Task<TenantProvisioningResultDto> ExecuteProvisioningTransactionAsync(
        RegisterTenantCommand command,
        AppUser user,
        bool isNewUser,
        Guid newTenantId,
        SubscriptionPlan plan,
        BusinessSubtype subtype,
        string normalizedPin,
        string? explicitSlug,
        CancellationToken ct)
    {
        await using var transaction = await _context.BeginTransactionAsync(ct);
        try
        {
            // A. Add new user if needed
            if (isNewUser && user.Id == 0)
            {
                await _context.AppUsers.AddAsync(user, ct);
                await _context.SaveChangesAsync(ct);
            }

            // B. Generate unique store slug
            var slug = explicitSlug ?? await _storeSlugService.GenerateUniqueSlugAsync(command.StoreName, newTenantId, ct);

            // Establish tenant context for the provisioning scope so ITenantEntity interceptor permits persistence
            _tenantContext.SetUnresolved();
            _tenantContext.SetTenant(newTenantId, slug);

            // C. Create Tenant
            var tenant = new Tenant(newTenantId, command.StoreName.Trim(), slug);
            await _context.Tenants.AddAsync(tenant, ct);

            // D. Initialize Counters (Starting at 100000, first issued value 100001)
            var invoiceCounter = new TenantInvoiceCounter(newTenantId, 100000);
            var barcodeCounter = new TenantBarcodeCounter(newTenantId, 100000);
            await _context.TenantInvoiceCounters.AddAsync(invoiceCounter, ct);
            await _context.TenantBarcodeCounters.AddAsync(barcodeCounter, ct);

            // E. Create Industry Profile
            var capabilities = command.SelectedCapabilities != null && command.SelectedCapabilities.Count > 0
                ? JsonSerializer.Serialize(command.SelectedCapabilities)
                : subtype.DefaultCapabilitiesJson;

            var profile = new TenantIndustryProfile(
                newTenantId,
                command.IndustryCode,
                command.BusinessSubtypeCode,
                capabilities,
                subtype.DefaultConfigurationsJson);
            await _context.TenantIndustryProfiles.AddAsync(profile, ct);

            // F. Create Tenant Branding Defaults
            var branding = new TenantBranding(
                newTenantId,
                command.StoreName.Trim(),
                command.Currency,
                command.LogoUrl,
                command.ReceiptHeader,
                command.ReceiptFooter);
            await _context.TenantBrandings.AddAsync(branding, ct);

            // G. Create Operational Settings
            var setting = new TenantSetting(
                newTenantId,
                command.Timezone,
                autoLockDurationSeconds: 300,
                thermalPrinterWidthMm: 80);
            await _context.TenantSettings.AddAsync(setting, ct);

            // H. Create TenantMembership and enroll mandatory Personal PIN
            var membership = new TenantMembership(
                newTenantId,
                user.Id,
                StoreRoles.TenantOwner,
                MembershipStatus.PendingPinEnrollment,
                PosSystem.Domain.Constants.SalesVisibilityScope.AllSales);

            var (pinHash, pinSalt, pepperVersion) = _personalPinService.HashPin(normalizedPin);
            membership.EnrollPin(pinHash, pinSalt, "SHA512", 220000, pepperVersion);
            await _context.TenantMemberships.AddAsync(membership, ct);

            // I. Create TerminalSession
            var session = new TerminalSession(newTenantId, user.Id, membership.Id, "DefaultTerminal");
            await _context.TerminalSessions.AddAsync(session, ct);

            // J. Create RefreshToken entity
            var (refreshTokenPlaintext, refreshTokenEntity) = _refreshTokenService.CreateRefreshToken(
                session.Id,
                user.Id,
                newTenantId);
            await _context.RefreshTokens.AddAsync(refreshTokenEntity, ct);

            // K. Initialize 14-Day Free Trial Subscription (DEC-P06-04)
            var subscription = new TenantSubscription(newTenantId, plan.Id);
            subscription.StartTrial(14);
            await _context.TenantSubscriptions.AddAsync(subscription, ct);

            // Persist all SQL entities inside the transaction
            await _context.SaveChangesAsync(ct);

            // L. PRE-COMMIT JWT SIGNING: Sign token in-memory before committing SQL
            var defaultSections = new List<string>
            {
                "Sales", "Products", "Inventory", "Purchases", "Categories", "Customers", "Settings", "Dashboard"
            };

            var (token, expiresAtUtc) = _jwtTokenService.GenerateSessionToken(
                user,
                membership,
                session,
                defaultSections);

            // M. Commit SQL Transaction
            await transaction.CommitAsync(ct);

            _logger.LogInformation(
                "Tenant '{StoreName}' ({TenantId}) with slug '{Slug}' successfully provisioned for user {UserId}. Trial plan: {PlanCode}.",
                tenant.Name, tenant.Id, tenant.Slug, user.Id, plan.Code);

            // Query user's active store list
            var userMemberships = await _context.TenantMemberships
                .IgnoreQueryFilters()
                .Include(m => m.Tenant)
                .Where(m => m.UserId == user.Id && m.IsActive)
                .ToListAsync(ct);

            var availableStores = userMemberships.Select(m => new UserStoreDto(
                m.TenantId,
                m.Tenant?.Name ?? "Store",
                m.Role,
                m.Status,
                m.IsActive,
                m.Id
            )).ToList();

            return new TenantProvisioningResultDto(
                Token: token,
                RefreshToken: refreshTokenPlaintext,
                ExpiresAtUtc: expiresAtUtc,
                TenantId: tenant.Id,
                TenantName: tenant.Name,
                TenantSlug: tenant.Slug,
                UserId: user.Id,
                FullName: user.FullName,
                PhoneNumber: user.PhoneNumber,
                Role: membership.Role,
                AssignedSections: defaultSections,
                SessionId: session.Id,
                AvailableStores: availableStores,
                Currency: branding.Currency,
                Timezone: setting.Timezone
            );
        }
        catch (Exception ex)
        {
            await transaction.RollbackAsync(ct);
            _logger.LogError(ex, "Transaction rolled back during tenant provisioning for store '{StoreName}'.", command.StoreName);
            throw;
        }
    }

    private static bool IsSlugConstraintConflict(DbUpdateException ex)
    {
        var message = ex.InnerException?.Message ?? ex.Message;
        return message.Contains("IX_Tenants_Slug", StringComparison.OrdinalIgnoreCase) ||
               message.Contains("duplicate key", StringComparison.OrdinalIgnoreCase) && message.Contains("Slug", StringComparison.OrdinalIgnoreCase);
    }

    private static bool IsPhoneConstraintConflict(DbUpdateException ex)
    {
        var message = ex.InnerException?.Message ?? ex.Message;
        return message.Contains("IX_AppUsers_PhoneNumber", StringComparison.OrdinalIgnoreCase) ||
               (message.Contains("duplicate key", StringComparison.OrdinalIgnoreCase) && message.Contains("PhoneNumber", StringComparison.OrdinalIgnoreCase));
    }
}
