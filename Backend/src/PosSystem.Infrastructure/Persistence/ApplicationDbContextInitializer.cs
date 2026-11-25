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

        // 1. Seed Draft Subscription Plans (Phase 05 - Seeded strictly with IsActive = false per ADR-006)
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
                "المحفظة الإلكترونية (E-Wallet)",
                "01000000000",
                "MONO Subscriptions",
                "قم بتحويل قيمة الاشتراك إلى المحفظة الإلكترونية الموضحة، ثم أدخل رقم الهاتف المحول منه وارفع صورة إيصال التحويل.",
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
