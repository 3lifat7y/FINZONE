using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Persistence;

public class ApplicationDbContextInitializer
{
    private readonly ApplicationDbContext _context;
    private readonly IPasswordHasher _passwordHasher;
    private readonly IPersonalPinService _pinService;
    private readonly IConfiguration _configuration;
    private readonly IHostEnvironment _environment;
    private readonly ILogger<ApplicationDbContextInitializer> _logger;

    public ApplicationDbContextInitializer(
        ApplicationDbContext context,
        IPasswordHasher passwordHasher,
        IConfiguration configuration,
        IHostEnvironment environment,
        ILogger<ApplicationDbContextInitializer> logger)
        : this(context, passwordHasher, new Services.PersonalPinService(configuration, environment), configuration, environment, logger)
    {
    }

    public ApplicationDbContextInitializer(
        ApplicationDbContext context,
        IPasswordHasher passwordHasher,
        IPersonalPinService pinService,
        IConfiguration configuration,
        IHostEnvironment environment,
        ILogger<ApplicationDbContextInitializer> logger)
    {
        _context = context;
        _passwordHasher = passwordHasher;
        _pinService = pinService;
        _configuration = configuration;
        _environment = environment;
        _logger = logger;
    }

    public async Task InitializeAsync()
    {
        try
        {
            if (_context.Database.IsSqlServer())
            {
                var shouldMigrate = _configuration.GetValue<bool?>(
                    "Database:ApplyMigrationsOnStartup") ?? _environment.IsDevelopment();

                if (shouldMigrate)
                {
                    _logger.LogInformation("Applying database migrations on startup...");
                    await _context.Database.MigrateAsync();
                    _logger.LogInformation("Database migrations applied successfully.");
                }
                else
                {
                    _logger.LogInformation(
                        "Database migration on startup is skipped in {Environment}. Migrations should be executed via deployment pipeline.",
                        _environment.EnvironmentName);
                }
            }
            else
            {
                await _context.Database.EnsureCreatedAsync();
            }
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "An error occurred while initializing the database.");
            throw;
        }
    }

    public async Task SeedAsync()
    {
        try
        {
            await TrySeedAsync();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "An error occurred while seeding the database.");
            throw;
        }
    }

    private async Task TrySeedAsync()
    {
        bool hasChanges = false;

        // 1. Provision Shared System PIN in SystemAuthSettings if empty (supports legacy PIN login fallback without requiring external PIN environment variables)
        var adminPassword = _configuration["ADMIN_PASSWORD"];
        if (string.IsNullOrWhiteSpace(adminPassword) && !_environment.IsProduction())
        {
            adminPassword = _environment.IsEnvironment("Testing") ? "Admin@123456" : "123456";
        }

        if (!await _context.SystemAuthSettings.IgnoreQueryFilters().AnyAsync())
        {
            var defaultPin = (!string.IsNullOrWhiteSpace(adminPassword) && System.Text.RegularExpressions.Regex.IsMatch(adminPassword.Trim(), "^[0-9]{6,8}$"))
                ? adminPassword.Trim()
                : "123456";

            var authSetting = new SystemAuthSetting(_passwordHasher.HashPassword(defaultPin));
            await _context.SystemAuthSettings.AddAsync(authSetting);
            hasChanges = true;
            _logger.LogInformation("Shared System PIN authentication table initialized.");
        }

        // 2. Optional Development Tenant provisioning (Disabled by default to ensure pristine multi-industry onboarding)
        var shouldProvisionDevTenant = _configuration.GetValue<bool>("Tenancy:ProvisionDefaultDevelopmentTenant");
        if (!_environment.IsProduction() && shouldProvisionDevTenant)
        {
            var defaultTenantIdStr = _configuration["Tenancy:DefaultTenantId"];
            if (Guid.TryParse(defaultTenantIdStr, out var defaultTenantId) && defaultTenantId != Guid.Empty)
            {
                if (!await _context.Tenants.IgnoreQueryFilters().AnyAsync(t => t.Id == defaultTenantId))
                {
                    var defaultTenant = new Tenant(defaultTenantId, "متجر تجريبي", "demo-store", true);
                    await _context.Tenants.AddAsync(defaultTenant);
                    hasChanges = true;
                    _logger.LogInformation("Default development Tenant provisioned: {TenantId}", defaultTenantId);
                }

                if (!await _context.TenantBarcodeCounters.IgnoreQueryFilters().AnyAsync(c => c.TenantId == defaultTenantId))
                {
                    var barcodeCounter = new TenantBarcodeCounter(defaultTenantId, 100000);
                    await _context.TenantBarcodeCounters.AddAsync(barcodeCounter);
                    hasChanges = true;
                    _logger.LogInformation("Default development Tenant Barcode Counter provisioned for {TenantId}", defaultTenantId);
                }

                if (!await _context.TenantInvoiceCounters.IgnoreQueryFilters().AnyAsync(c => c.TenantId == defaultTenantId))
                {
                    var invoiceCounter = new TenantInvoiceCounter(defaultTenantId, 100000, 100000);
                    await _context.TenantInvoiceCounters.AddAsync(invoiceCounter);
                    hasChanges = true;
                    _logger.LogInformation("Default development Tenant Invoice Counter provisioned for {TenantId}", defaultTenantId);
                }
            }
        }

        // 3. Provision Initial Admin Account using ADMIN_PHONE_NUMBER and ADMIN_PASSWORD
        var rawAdminPhone = _configuration["ADMIN_PHONE_NUMBER"];
        if (string.IsNullOrWhiteSpace(rawAdminPhone))
        {
            if (_environment.IsProduction())
            {
                _logger.LogCritical("Missing required 'ADMIN_PHONE_NUMBER' environment variable in Production.");
                throw new InvalidOperationException("Missing required 'ADMIN_PHONE_NUMBER' environment variable in Production. Initial Admin provisioning cannot proceed.");
            }
            rawAdminPhone = "01004799796";
        }
        var initialAdminPhone = AppUser.NormalizePhoneNumber(rawAdminPhone);

        var existingAdmin = await _context.AppUsers
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(u => u.PhoneNumber == initialAdminPhone || u.Role == Roles.Admin);

        if (existingAdmin != null)
        {
            // Reconcile phone and full name if empty or missing
            if (string.IsNullOrWhiteSpace(existingAdmin.PhoneNumber) || string.IsNullOrWhiteSpace(existingAdmin.FullName))
            {
                existingAdmin.UpdateProfile(
                    string.IsNullOrWhiteSpace(existingAdmin.FullName) ? "المدير العام" : existingAdmin.FullName,
                    string.IsNullOrWhiteSpace(existingAdmin.PhoneNumber) ? initialAdminPhone : existingAdmin.PhoneNumber);
                hasChanges = true;
                _logger.LogInformation("Administrator profile reconciled with phone {Phone}.", existingAdmin.PhoneNumber);
            }

            // Ensure Super Admin phone matches configured ADMIN_PHONE_NUMBER
            if (!string.IsNullOrWhiteSpace(initialAdminPhone) && existingAdmin.PhoneNumber != initialAdminPhone)
            {
                existingAdmin.UpdateProfile(existingAdmin.FullName, initialAdminPhone);
                hasChanges = true;
                _logger.LogInformation("Administrator phone reconciled to configured ADMIN_PHONE_NUMBER {Phone}.", initialAdminPhone);
            }

            // Ensure the account is active
            if (!existingAdmin.IsActive)
            {
                existingAdmin.Activate();
                hasChanges = true;
                _logger.LogInformation("Administrator account activated.");
            }

            // Ensure the role is Admin
            if (existingAdmin.Role != Roles.Admin)
            {
                existingAdmin.SetRole(Roles.Admin);
                hasChanges = true;
                _logger.LogInformation("Administrator role verified.");
            }

            // Never overwrite an existing Admin password automatically on every application startup in Production.
            // In Development (or if explicit reset flag is provided), sync password if not matching.
            var resetPassword = _configuration.GetValue<bool?>("ADMIN_RESET_PASSWORD_ON_STARTUP") ?? false;
            if ((resetPassword || _environment.IsDevelopment()) && !string.IsNullOrWhiteSpace(adminPassword) && !_passwordHasher.VerifyPassword(existingAdmin.PasswordHash, adminPassword.Trim()))
            {
                existingAdmin.SetPasswordHash(_passwordHasher.HashPassword(adminPassword.Trim()));
                hasChanges = true;
                _logger.LogInformation("Administrator password synchronized to configured password in development.");
            }
            else
            {
                _logger.LogInformation("Admin account verified. Password preserved.");
            }
        }
        else
        {
            if (string.IsNullOrWhiteSpace(adminPassword))
            {
                if (_environment.IsProduction())
                {
                    _logger.LogCritical("Missing required 'ADMIN_PASSWORD' environment variable during production startup with no existing Admin.");
                    throw new InvalidOperationException("Missing required 'ADMIN_PASSWORD' environment variable in Production. Initial Admin provisioning cannot proceed.");
                }

                adminPassword = "123456";
            }

            var admin = new AppUser(
                username: "admin_" + initialAdminPhone,
                phoneNumber: initialAdminPhone,
                fullName: "المدير العام",
                passwordHash: _passwordHasher.HashPassword(adminPassword.Trim()),
                role: Roles.Admin);
            admin.Activate();

            await _context.AppUsers.AddAsync(admin);
            hasChanges = true;
            _logger.LogInformation("Initial Admin Account ({Phone}) successfully provisioned.", initialAdminPhone);
        }

        // 4. Provision Initial Store Owner Membership (Phase 04)
        var primaryOwnerPhone = Environment.GetEnvironmentVariable("MONO_PRIMARY_STORE_OWNER_PHONE")
            ?? Environment.GetEnvironmentVariable("FINZONE_PRIMARY_STORE_OWNER_PHONE")
            ?? _configuration["MONO_PRIMARY_STORE_OWNER_PHONE"]
            ?? _configuration["FINZONE_PRIMARY_STORE_OWNER_PHONE"]
            ?? initialAdminPhone;

        var normalizedOwnerPhone = AppUser.NormalizePhoneNumber(primaryOwnerPhone);
        var ownerUser = await _context.AppUsers
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(u => u.PhoneNumber == normalizedOwnerPhone);

        var primaryTenant = await _context.Tenants.IgnoreQueryFilters().FirstOrDefaultAsync();
        if (ownerUser != null && primaryTenant != null && shouldProvisionDevTenant)
        {
            var membership = await _context.TenantMemberships
                .IgnoreQueryFilters()
                .FirstOrDefaultAsync(m => m.TenantId == primaryTenant.Id && m.UserId == ownerUser.Id);

            if (membership == null)
            {
                var newMembership = new TenantMembership(
                    primaryTenant.Id,
                    ownerUser.Id,
                    StoreRoles.TenantOwner,
                    MembershipStatus.Active,
                    Domain.Constants.SalesVisibilityScope.AllSales);

                var (pinHash, salt, pepperVersion) = _pinService.HashPin("123456");
                newMembership.EnrollPin(pinHash, salt, "SHA512", 220000, pepperVersion);

                await _context.TenantMemberships.AddAsync(newMembership);
                hasChanges = true;
                _logger.LogInformation("Initial Store Owner Membership provisioned for user {UserId} in tenant {TenantId}.", ownerUser.Id, primaryTenant.Id);
            }
        }

        // 5. Seed Draft Subscription Plans (Phase 05 - Seeded strictly with IsActive = false per ADR-006)
        var starterPlan = await _context.SubscriptionPlans.IgnoreQueryFilters().FirstOrDefaultAsync(p => p.Code == "Starter");
        if (starterPlan == null)
        {
            starterPlan = new SubscriptionPlan(
                name: "Starter Plan",
                code: "Starter",
                description: "الخطة الأساسية لمتاجر التجزئة الفردية.",
                monthlyPrice: 19.00m,
                annualPrice: 190.00m,
                maxProducts: 500,
                maxUsers: 2,
                maxMonthlyAiScans: 0,
                maxBranches: 1,
                isActive: false,
                trialDays: 14);

            starterPlan.AddFeature(FeatureCodes.PosSalesCheckout);
            starterPlan.AddFeature(FeatureCodes.PosBarcodeScanning);
            starterPlan.AddFeature(FeatureCodes.PosDraftSales);
            starterPlan.AddFeature(FeatureCodes.PosReturns);
            starterPlan.AddFeature(FeatureCodes.ProductStandard);
            starterPlan.AddFeature(FeatureCodes.InventoryBasicTracking);
            starterPlan.AddFeature(FeatureCodes.InventoryCycleCounts);
            starterPlan.AddFeature(FeatureCodes.ReportsDailySales);

            await _context.SubscriptionPlans.AddAsync(starterPlan);
            hasChanges = true;
        }

        var proPlan = await _context.SubscriptionPlans.IgnoreQueryFilters().FirstOrDefaultAsync(p => p.Code == "Professional");
        if (proPlan == null)
        {
            proPlan = new SubscriptionPlan(
                name: "Professional Plan",
                code: "Professional",
                description: "خطة المحترفين لمتاجر التجزئة المتقدمة ذات المتغيرات والتشغيلات والبيع الآجل.",
                monthlyPrice: 49.00m,
                annualPrice: 490.00m,
                maxProducts: 2500,
                maxUsers: 5,
                maxMonthlyAiScans: 50,
                maxBranches: 1,
                isActive: false,
                trialDays: 14);

            proPlan.AddFeature(FeatureCodes.PosSalesCheckout);
            proPlan.AddFeature(FeatureCodes.PosBarcodeScanning);
            proPlan.AddFeature(FeatureCodes.PosDraftSales);
            proPlan.AddFeature(FeatureCodes.PosReturns);
            proPlan.AddFeature(FeatureCodes.ProductStandard);
            proPlan.AddFeature(FeatureCodes.InventoryBasicTracking);
            proPlan.AddFeature(FeatureCodes.InventoryCycleCounts);
            proPlan.AddFeature(FeatureCodes.ReportsDailySales);
            proPlan.AddFeature(FeatureCodes.ProductVariants);
            proPlan.AddFeature(FeatureCodes.InventoryBatches);
            proPlan.AddFeature(FeatureCodes.InventoryExpiry);
            proPlan.AddFeature(FeatureCodes.PosCreditSales);
            proPlan.AddFeature(FeatureCodes.ReportsProfitAndLoss);
            proPlan.AddFeature(FeatureCodes.ReportsInventoryValuation);
            proPlan.AddFeature(FeatureCodes.AiInvoiceOcr);

            await _context.SubscriptionPlans.AddAsync(proPlan);
            hasChanges = true;
        }

        var enterprisePlan = await _context.SubscriptionPlans.IgnoreQueryFilters().FirstOrDefaultAsync(p => p.Code == "Enterprise");
        if (enterprisePlan == null)
        {
            enterprisePlan = new SubscriptionPlan(
                name: "Enterprise Plan",
                code: "Enterprise",
                description: "خطة المؤسسات وسلاسل الفروع وإدارة الطاولات والتنبؤ بالذكاء الاصطناعي.",
                monthlyPrice: 99.00m,
                annualPrice: 990.00m,
                maxProducts: 10000,
                maxUsers: 15,
                maxMonthlyAiScans: 250,
                maxBranches: 3,
                isActive: false,
                trialDays: 14);

            enterprisePlan.AddFeature(FeatureCodes.PosSalesCheckout);
            enterprisePlan.AddFeature(FeatureCodes.PosBarcodeScanning);
            enterprisePlan.AddFeature(FeatureCodes.PosDraftSales);
            enterprisePlan.AddFeature(FeatureCodes.PosReturns);
            enterprisePlan.AddFeature(FeatureCodes.ProductStandard);
            enterprisePlan.AddFeature(FeatureCodes.InventoryBasicTracking);
            enterprisePlan.AddFeature(FeatureCodes.InventoryCycleCounts);
            enterprisePlan.AddFeature(FeatureCodes.ReportsDailySales);
            enterprisePlan.AddFeature(FeatureCodes.ProductVariants);
            enterprisePlan.AddFeature(FeatureCodes.InventoryBatches);
            enterprisePlan.AddFeature(FeatureCodes.InventoryExpiry);
            enterprisePlan.AddFeature(FeatureCodes.PosCreditSales);
            enterprisePlan.AddFeature(FeatureCodes.ReportsProfitAndLoss);
            enterprisePlan.AddFeature(FeatureCodes.ReportsInventoryValuation);
            enterprisePlan.AddFeature(FeatureCodes.AiInvoiceOcr);
            enterprisePlan.AddFeature(FeatureCodes.AiForecasting);
            enterprisePlan.AddFeature(FeatureCodes.SalesTableManagement);
            enterprisePlan.AddFeature(FeatureCodes.SalesKitchenOrders);
            enterprisePlan.AddFeature(FeatureCodes.StoreMultiBranch);

            await _context.SubscriptionPlans.AddAsync(enterprisePlan);
            hasChanges = true;
        }

        // 6. Seed Manual Payment Configurations (Phase 05)
        var vfCash = await _context.ManualPaymentConfigurations.IgnoreQueryFilters().FirstOrDefaultAsync(c => c.MethodCode == ManualPaymentMethodCodes.VodafoneCash);
        if (vfCash == null)
        {
            vfCash = new ManualPaymentConfiguration(
                ManualPaymentMethodCodes.VodafoneCash,
                "فودافون كاش (Vodafone Cash)",
                "01000000000",
                "MONO Subscriptions",
                "قم بتحويل قيمة الاشتراك إلى محفظة فودافون كاش الموضحة، ثم أدخل رقم الهاتف المحول منه وارفع صورة إيصال التحويل.",
                true);
            await _context.ManualPaymentConfigurations.AddAsync(vfCash);
            hasChanges = true;
        }

        var instaPay = await _context.ManualPaymentConfigurations.IgnoreQueryFilters().FirstOrDefaultAsync(c => c.MethodCode == ManualPaymentMethodCodes.InstaPay);
        if (instaPay == null)
        {
            instaPay = new ManualPaymentConfiguration(
                ManualPaymentMethodCodes.InstaPay,
                "انستاباي (InstaPay)",
                "mono@instapay",
                "MONO Software Solutions",
                "قم بتحويل قيمة الاشتراك عبر تطبيق انستاباي إلى العنوان الموضح (IPA) وارفع صورة تأكيد التحويل.",
                true);
            await _context.ManualPaymentConfigurations.AddAsync(instaPay);
            hasChanges = true;
        }

        var whatsApp = await _context.ManualPaymentConfigurations.IgnoreQueryFilters().FirstOrDefaultAsync(c => c.MethodCode == ManualPaymentMethodCodes.WhatsApp);
        if (whatsApp == null)
        {
            whatsApp = new ManualPaymentConfiguration(
                ManualPaymentMethodCodes.WhatsApp,
                "تواصل عبر واتساب (WhatsApp Direct)",
                "+20100000000",
                "فريق مبيعات ودعم MONO",
                "تواصل مباشرة مع فريق المبيعات للاستفسار وتفعيل الاشتراك يدوياً.",
                true);
            await _context.ManualPaymentConfigurations.AddAsync(whatsApp);
            hasChanges = true;
        }

        // 7. Ensure All Active Tenants have active/trial subscription for dev/test environments
        if (hasChanges)
        {
            await _context.SaveChangesAsync();
            hasChanges = false;
        }

        var defaultPlan = await _context.SubscriptionPlans
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(p => p.Code == "Enterprise")
            ?? enterprisePlan ?? proPlan ?? starterPlan;

        if (defaultPlan != null)
        {
            var activeTenants = await _context.Tenants.IgnoreQueryFilters().ToListAsync();
            foreach (var tenant in activeTenants)
            {
                var existingSub = await _context.TenantSubscriptions
                    .IgnoreQueryFilters()
                    .FirstOrDefaultAsync(s => s.TenantId == tenant.Id);

                if (existingSub == null)
                {
                    var newSub = new TenantSubscription(
                        tenant.Id,
                        defaultPlan.Id,
                        SubscriptionStatus.Active,
                        BillingCycle.Annual,
                        startDateUtc: DateTime.UtcNow.AddMonths(-1),
                        endDateUtc: DateTime.UtcNow.AddYears(1));

                    await _context.TenantSubscriptions.AddAsync(newSub);
                    hasChanges = true;
                    _logger.LogInformation("Provisioned default Subscription for tenant {TenantId}.", tenant.Id);
                }
            }
        }

        if (hasChanges)
        {
            await _context.SaveChangesAsync();
        }

        // 8. Seed Phase 06 Industry Catalog and Business Subtypes
        await SeedIndustryCatalogAsync();
    }

    private async Task SeedIndustryCatalogAsync()
    {
        var existingIndustriesCount = await _context.Industries.IgnoreQueryFilters().CountAsync();
        if (existingIndustriesCount > 0)
        {
            return;
        }

        var catalog = new List<(Industry Industry, List<BusinessSubtype> Subtypes)>
        {
            (
                new Industry(
                    "RETAIL_FOOD",
                    "Food & Beverage Retail",
                    "تجارة المواد الغذائية والتموينية",
                    "Supermarkets, grocery stores, bakeries, and food shops",
                    "سوبرماركت، بقالة، محامص، مخابز، ومحلات الأغذية",
                    "shopping-cart",
                    1),
                new List<BusinessSubtype>
                {
                    new BusinessSubtype(
                        "FOOD_SUPERMARKET",
                        "RETAIL_FOOD",
                        "Supermarket & Hypermarket",
                        "سوبرماركت وهايبر ماركت",
                        "High volume retail with expiry and scale integration",
                        "مبيعات عالية مع تتبع الصلاحيات والموازين الإلكترونية",
                        1,
                        true,
                        "[\"ExpiryTracking\", \"WeightScale\", \"BarcodeScanning\", \"BatchTracking\"]",
                        "{\"defaultUnit\": \"Piece\", \"allowDecimalQuantity\": true, \"enableWeightBarcode\": true}"),
                    new BusinessSubtype(
                        "FOOD_GROCERY",
                        "RETAIL_FOOD",
                        "Grocery & Mini Market",
                        "بقالة وتموينات",
                        "Neighborhood grocery with fast barcode checkout",
                        "بقالة وسوبرماركت صغير مع بيع سريع بالباركود",
                        2,
                        true,
                        "[\"BarcodeScanning\", \"QuickCheckout\"]",
                        "{\"defaultUnit\": \"Piece\", \"allowDecimalQuantity\": false}"),
                    new BusinessSubtype(
                        "FOOD_ROASTERY",
                        "RETAIL_FOOD",
                        "Roastery & Nuts",
                        "محمصة ومكسرات وعطارة",
                        "Weighed products, spices, and nuts",
                        "منتجات بالوزن ومكسرات وعطارة",
                        3,
                        true,
                        "[\"WeightScale\", \"BarcodeScanning\"]",
                        "{\"defaultUnit\": \"Kg\", \"allowDecimalQuantity\": true}")
                }
            ),
            (
                new Industry(
                    "RETAIL_FASHION",
                    "Fashion & Apparel",
                    "تجارة الأزياء والملابس",
                    "Clothing, footwear, bags, and fashion accessories",
                    "محلات الملابس، الأحذية، الحقائب، والإكسسوارات",
                    "shirt",
                    2),
                new List<BusinessSubtype>
                {
                    new BusinessSubtype(
                        "FASHION_CLOTHING",
                        "RETAIL_FASHION",
                        "Clothing & Apparel",
                        "ملابس وأزياء",
                        "Apparel with size and color matrix",
                        "أزياء وملابس مع إدارة المقاسات والألوان",
                        1,
                        true,
                        "[\"ProductVariants\", \"BarcodeScanning\", \"SizeColorMatrix\"]",
                        "{\"defaultUnit\": \"Piece\", \"enableVariants\": true}"),
                    new BusinessSubtype(
                        "FASHION_FOOTWEAR",
                        "RETAIL_FASHION",
                        "Footwear & Bags",
                        "أحذية وحقائب جلدية",
                        "Shoes and leather accessories",
                        "أحذية وحقائب وإكسسوارات جلدية",
                        2,
                        true,
                        "[\"ProductVariants\", \"BarcodeScanning\"]",
                        "{\"defaultUnit\": \"Pair\", \"enableVariants\": true}"),
                    new BusinessSubtype(
                        "FASHION_PERFUMES",
                        "RETAIL_FASHION",
                        "Perfumes & Scents",
                        "عطور ومستحضرات تجميل",
                        "Fragrances, beauty products, and cosmetics",
                        "عطور، مستحضرات تجميل، ومنتجات عناية",
                        3,
                        true,
                        "[\"BarcodeScanning\", \"ExpiryTracking\"]",
                        "{\"defaultUnit\": \"Piece\"}")
                }
            ),
            (
                new Industry(
                    "HEALTHCARE_PHARMACY",
                    "Healthcare & Pharmacy",
                    "الصيدليات والمستلزمات الطبية",
                    "Community pharmacies, drugstores, and medical equipment",
                    "صيدليات المجتمع، مستحضرات طبية، وتجهيزات علاجية",
                    "pill",
                    3),
                new List<BusinessSubtype>
                {
                    new BusinessSubtype(
                        "HEALTH_PHARMACY",
                        "HEALTHCARE_PHARMACY",
                        "Community Pharmacy",
                        "صيدلية مجتمعية",
                        "Strict batch tracking, expiry dates, and prescriptions",
                        "صيدلية مع تتبع التشغيلات والصلاحيات والروشتات",
                        1,
                        true,
                        "[\"ExpiryTracking\", \"BatchTracking\", \"BarcodeScanning\", \"PrescriptionReference\"]",
                        "{\"defaultUnit\": \"Box\", \"requireExpiryOnSale\": true}"),
                    new BusinessSubtype(
                        "HEALTH_SUPPLIES",
                        "HEALTHCARE_PHARMACY",
                        "Medical Supplies",
                        "مستلزمات وأجهزة طبية",
                        "Medical apparatus, devices, and durable supplies",
                        "أجهزة ومستلزمات طبية وتجهيزات عيادات",
                        2,
                        true,
                        "[\"BarcodeScanning\", \"BatchTracking\", \"WarrantyTracking\"]",
                        "{\"defaultUnit\": \"Piece\"}")
                }
            ),
            (
                new Industry(
                    "ELECTRONICS",
                    "Electronics & Appliances",
                    "الأجهزة والإلكترونيات",
                    "Phones, computers, home appliances, and accessories",
                    "هواتف ذكية، أجهزة حاسوب، أجهزة منزلية وإلكترونيات",
                    "smartphone",
                    4),
                new List<BusinessSubtype>
                {
                    new BusinessSubtype(
                        "ELEC_PHONES",
                        "ELECTRONICS",
                        "Mobile Phones & Accessories",
                        "هواتف ذكية وإكسسوارات",
                        "Serial number and IMEI tracking for phones",
                        "تتبع السيريال والضمان للهواتف والإكسسوارات",
                        1,
                        true,
                        "[\"SerialNumberTracking\", \"WarrantyTracking\", \"BarcodeScanning\"]",
                        "{\"defaultUnit\": \"Piece\", \"enableSerialTracking\": true}"),
                    new BusinessSubtype(
                        "ELEC_HOME",
                        "ELECTRONICS",
                        "Home Appliances",
                        "أجهزة منزلية وإلكترونيات",
                        "Appliances with warranty and serial numbers",
                        "أجهزة كهربائية ومنزلية مع شهادات الضمان",
                        2,
                        true,
                        "[\"SerialNumberTracking\", \"WarrantyTracking\", \"DeliveryNotes\"]",
                        "{\"defaultUnit\": \"Piece\"}")
                }
            ),
            (
                new Industry(
                    "RESTAURANT_CAFE",
                    "Restaurants & Cafes",
                    "المطاعم والمقاهي",
                    "Cafes, fast food, casual dining, and bakeries",
                    "مقاهي، مطاعم وجبات سريعة، كافيهات، ومطاعم عائلية",
                    "utensils",
                    5),
                new List<BusinessSubtype>
                {
                    new BusinessSubtype(
                        "REST_CAFE",
                        "RESTAURANT_CAFE",
                        "Cafe & Coffee Shop",
                        "مقهى وكافيه",
                        "Specialty coffee, drinks, and snacks",
                        "مشروبات ساخنة وباردة ومخبوزات وسناكس",
                        1,
                        true,
                        "[\"KitchenOrders\", \"TableManagement\", \"QuickCheckout\"]",
                        "{\"defaultUnit\": \"Cup\", \"enableKitchenDisplay\": true}"),
                    new BusinessSubtype(
                        "REST_CASUAL",
                        "RESTAURANT_CAFE",
                        "Fast Food & Casual Dining",
                        "مطعم وجبات سريعة",
                        "Dine-in, takeaway, and delivery orders",
                        "وجبات سريعة وصالة وتيك أواي وطلبات خارجية",
                        2,
                        true,
                        "[\"KitchenOrders\", \"TableManagement\", \"DeliveryOrders\"]",
                        "{\"defaultUnit\": \"Meal\", \"enableKitchenDisplay\": true}")
                }
            ),
            (
                new Industry(
                    "GENERAL_RETAIL",
                    "General Retail",
                    "تجارة التجزئة العامة",
                    "General merchandise, gifts, stationery, and variety stores",
                    "متاجر منوعات، هدايا، مكتبات، وتجارة التجزئة المتنوعة",
                    "store",
                    6),
                new List<BusinessSubtype>
                {
                    new BusinessSubtype(
                        "RETAIL_GENERAL",
                        "GENERAL_RETAIL",
                        "General Merchandise & Variety",
                        "متجر منوعات وتجزئة عامة",
                        "General retail operations with barcode POS",
                        "مبيعات تجزئة عامة ونقاط بيع سريعة",
                        1,
                        true,
                        "[\"BarcodeScanning\", \"QuickCheckout\"]",
                        "{\"defaultUnit\": \"Piece\"}")
                }
            )
        };

        foreach (var item in catalog)
        {
            await _context.Industries.AddAsync(item.Industry);
            foreach (var subtype in item.Subtypes)
            {
                await _context.BusinessSubtypes.AddAsync(subtype);
            }
        }

        await _context.SaveChangesAsync();
        _logger.LogInformation("Industry Catalog and Business Subtypes seeded successfully ({Count} industries).", catalog.Count);
    }
}
