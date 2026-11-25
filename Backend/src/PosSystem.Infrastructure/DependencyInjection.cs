using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.IdentityModel.Tokens;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Contracts.Payment;
using PosSystem.Domain.Constants;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Persistence.Interceptors;
using PosSystem.Infrastructure.Services;
using PosSystem.Infrastructure.Services.Payments;

namespace PosSystem.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructureServices(
        this IServiceCollection services,
        IConfiguration configuration,
        IHostEnvironment environment)
    {
        services.AddHttpContextAccessor();
        services.AddMemoryCache();
        services.AddDistributedMemoryCache();
        services.AddSingleton<IDateTimeProvider, DateTimeProvider>();
        services.AddScoped<ITimeZoneService, TimeZoneService>();
        services.AddScoped<ICurrentUserService, CurrentUserService>();

        services.AddSingleton<IPasswordHasher, PasswordHasher>();
        services.AddSingleton<IAdminConfiguration, AdminConfiguration>();
        services.AddScoped<IJwtTokenService, JwtTokenService>();
        services.AddSingleton<IPersonalPinService, PersonalPinService>();
        services.AddScoped<IRefreshTokenService, RefreshTokenService>();
        services.AddScoped<IStoreSwitchLockCoordinator, StoreSwitchLockCoordinator>();
        services.AddScoped<ITerminalSessionService, TerminalSessionService>();
        services.AddScoped<ISqlMaintenanceCleanupService, SqlMaintenanceCleanupService>();
        services.AddHostedService<SecurityOutboxProcessor>();
        services.AddSingleton<IBarcodeService, BarcodeService>();
        services.AddSingleton<IScaleBarcodeParser, ScaleBarcodeParser>();
        services.AddScoped<IBarcodeSequenceGenerator, BarcodeSequenceGenerator>();
        services.AddScoped<IInventoryService, InventoryService>();
        services.AddScoped<ISalesInvoiceNumberGenerator, SalesInvoiceNumberGenerator>();
        services.AddScoped<IReturnInvoiceNumberGenerator, ReturnInvoiceNumberGenerator>();

        // Multi-Tenancy Core Foundation (Phase 02)
        services.AddScoped<ITenantContext, TenantContext>();
        services.AddScoped<ITenantStorageService, TenantStorageService>();
        services.AddScoped<ITenantCacheService, TenantCacheService>();
        services.AddScoped<ITenantScopeExecutor, TenantScopeExecutor>();

        // Subscription & Entitlements Foundation (Phase 05)
        services.AddScoped<ISubscriptionLifecycleService, SubscriptionLifecycleService>();
        services.AddScoped<IEntitlementService, EntitlementService>();
        services.AddScoped<IUsageTrackingService, UsageTrackingService>();

        // Payment Infrastructure & Manual Providers (Phase 05)
        services.AddScoped<IPaymentProvider, VodafoneCashPaymentProvider>();
        services.AddScoped<IPaymentProvider, InstaPayPaymentProvider>();
        services.AddScoped<IPaymentProvider, WhatsAppActivationPaymentProvider>();
        services.AddScoped<IPaymentProviderRegistry, PaymentProviderRegistry>();
        services.AddScoped<IEmailNotificationService, EmailNotificationService>();
        services.AddScoped<IPaymentService, PaymentService>();

        // Registration & Onboarding Foundation (Phase 06)
        services.AddScoped<IPhoneVerificationService, PhoneVerificationService>();
        services.AddScoped<IStoreSlugService, StoreSlugService>();
        services.AddScoped<ITenantProvisioningService, TenantProvisioningService>();

        // Sales & Profit Visibility Scope Foundation (Phase 07)
        services.AddScoped<ISalesVisibilityService, SalesVisibilityService>();

        // Interceptors
        services.AddScoped<AuditableEntitySaveChangesInterceptor>();
        services.AddScoped<TenantSaveChangesInterceptor>();

        // Database Configuration - Explicit and Environment-Aware Provider Selection
        // Step 1: Resolve provider explicitly BEFORE any provider-specific configuration
        string dbProvider;
        if (environment.IsProduction())
        {
            // Production MUST always use SQL Server. SQLite is strictly prohibited in Production.
            dbProvider = "SqlServer";
        }
        else
        {
            dbProvider = configuration["DatabaseProvider"] ?? "SqlServer";
        }

        var connectionString = configuration.GetConnectionString("DefaultConnection");

        services.AddDbContext<ApplicationDbContext>((sp, options) =>
        {
            if (dbProvider.Equals("InMemory", StringComparison.OrdinalIgnoreCase))
            {
                var dbName = configuration["DatabaseName"] ?? "PosSystemInMemoryDb";
                options.UseInMemoryDatabase(dbName);
                options.ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.InMemoryEventId.TransactionIgnoredWarning));
            }
            else if (dbProvider.Equals("Sqlite", StringComparison.OrdinalIgnoreCase))
            {
                // Safety Assertion: SQLite is strictly forbidden in Production
                if (environment.IsProduction())
                {
                    throw new InvalidOperationException(
                        "SQLite provider is strictly prohibited in Production environment. Production must use SQL Server.");
                }

                if (string.IsNullOrWhiteSpace(connectionString) || connectionString.Contains("%LocalAppData%", StringComparison.OrdinalIgnoreCase))
                {
                    var localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                    var appDataDir = Path.Combine(localAppData, "Finzone");
                    var dataDir = Path.Combine(appDataDir, "data");
                    Directory.CreateDirectory(dataDir);
                    var dbPath = Path.Combine(dataDir, "pos.db");
                    connectionString = $"Data Source={dbPath}";
                }

                options.UseSqlite(connectionString);
            }
            else
            {
                // Production & Default: SQL Server only
                // NEVER executes SQLite local directory creation or calls SpecialFolder.LocalApplicationData
                if (string.IsNullOrWhiteSpace(connectionString))
                {
                    throw new InvalidOperationException(
                        "Database connection string 'DefaultConnection' is missing or empty. " +
                        "In Production, supply it via the 'ConnectionStrings__DefaultConnection' environment variable.");
                }

                options.UseSqlServer(connectionString);
            }
        });

        services.AddScoped<IApplicationDbContext>(sp => sp.GetRequiredService<ApplicationDbContext>());
        services.AddScoped<ApplicationDbContextInitializer>();

        // JWT Bearer Authentication Configuration
        var secretKey = configuration["Jwt:SecretKey"];
        if (environment.IsProduction())
        {
            if (string.IsNullOrWhiteSpace(secretKey) || secretKey.Contains("DefaultDevSecretKey") || secretKey.Length < 32)
            {
                throw new InvalidOperationException(
                    "Insecure or missing JWT SecretKey detected in Production. A strong key (at least 32 characters) must be configured via 'Jwt__SecretKey'.");
            }
        }
        else
        {
            secretKey ??= "FinzonePOSDefaultDevSecretKey20261105!";
        }

        var issuer = configuration["Jwt:Issuer"] ?? "PosSystem.Api";
        var audience = configuration["Jwt:Audience"] ?? "PosSystem.Client";

        services.AddAuthentication(options =>
        {
            options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
            options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
        })
        .AddJwtBearer(options =>
        {
            options.RequireHttpsMetadata = false;
            options.SaveToken = true;
            options.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidateAudience = true,
                ValidateLifetime = true,
                ValidateIssuerSigningKey = true,
                ValidIssuer = issuer,
                ValidAudience = audience,
                IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secretKey)),
                ClockSkew = TimeSpan.Zero
            };
            options.Events = new JwtBearerEvents
            {
                OnTokenValidated = async context =>
                {
                    var dbContext = context.HttpContext.RequestServices.GetRequiredService<IApplicationDbContext>();
                    var userIdClaim = context.Principal?.FindFirst(ClaimTypes.NameIdentifier)?.Value
                        ?? context.Principal?.FindFirst("sub")?.Value;

                    if (int.TryParse(userIdClaim, out var userId))
                    {
                        var user = await dbContext.AppUsers
                            .IgnoreQueryFilters()
                            .AsNoTracking()
                            .FirstOrDefaultAsync(u => u.Id == userId);

                        if (user == null || user.IsDeleted || !user.IsActive)
                        {
                            context.Fail("تم تعطيل أو حذف هذا الحساب. يرجى التواصل مع إدارة النظام.");
                        }
                    }
                }
            };
        });

        services.AddAuthorization(options =>
        {
            // Phase 04 Core Granular Governance Policies
            // 1. Mandatory Business Rule: Exclusive Purchase Invoice Cancellation (Decisions 06 & 09)
            options.AddPolicy("Purchases.CancelReceived", policy =>
                policy.RequireAssertion(context =>
                    context.User.IsInRole(StoreRoles.TenantOwner) ||
                    context.User.IsInRole(PlatformRoles.SuperAdmin) ||
                    context.User.IsInRole(Roles.Admin)));

            // 2. User Administration Policy
            options.AddPolicy("Users.Manage", policy =>
                policy.RequireAssertion(context =>
                    context.User.IsInRole(StoreRoles.TenantOwner) ||
                    context.User.IsInRole(Roles.Admin)));

            // 3. Platform Administration Policy
            options.AddPolicy("Platform.AdminOnly", policy =>
                policy.RequireAssertion(context =>
                    context.User.IsInRole(PlatformRoles.SuperAdmin) ||
                    context.User.IsInRole(Roles.Admin)));

            // 4. Tenant Subscription & Payment Policies (Phase 05)
            options.AddPolicy("Tenant.OwnerOnly", policy =>
                policy.RequireAssertion(context =>
                    context.User.IsInRole(StoreRoles.TenantOwner) ||
                    context.User.IsInRole(PlatformRoles.SuperAdmin) ||
                    context.User.IsInRole(Roles.Admin)));

            options.AddPolicy("Tenant.Staff", policy =>
                policy.RequireAssertion(context =>
                    context.User.IsInRole(StoreRoles.TenantOwner) ||
                    context.User.IsInRole(PlatformRoles.SuperAdmin) ||
                    context.User.IsInRole(Roles.Admin) ||
                    context.User.IsInRole(StoreRoles.Cashier) ||
                    context.User.IsInRole(StoreRoles.StoreManager) ||
                    context.User.IsInRole(StoreRoles.StockClerk)));

            // Standard section-based authorization
            foreach (var section in Sections.All)
            {
                options.AddPolicy($"Section.{section}", policy =>
                    policy.RequireAssertion(context =>
                        context.User.IsInRole(StoreRoles.TenantOwner) ||
                        context.User.IsInRole(Roles.Admin) ||
                        context.User.HasClaim(c => c.Type == "section" && (c.Value == section ||
                            (section == Sections.Purchases && c.Value == Sections.Suppliers) ||
                            (section == Sections.Suppliers && c.Value == Sections.Purchases)))));
            }

            // Cross-section lookup and query policies for authorized workflows
            options.AddPolicy("Lookup.Categories", policy =>
                policy.RequireAssertion(context =>
                    context.User.IsInRole(StoreRoles.TenantOwner) ||
                    context.User.IsInRole(Roles.Admin) ||
                    context.User.HasClaim(c => c.Type == "section" && (
                        c.Value == Sections.Categories ||
                        c.Value == Sections.Products ||
                        c.Value == Sections.Inventory ||
                        c.Value == Sections.Purchases ||
                        c.Value == Sections.Suppliers ||
                        c.Value == Sections.Sales))));

            options.AddPolicy("Lookup.Suppliers", policy =>
                policy.RequireAssertion(context =>
                    context.User.IsInRole(StoreRoles.TenantOwner) ||
                    context.User.IsInRole(Roles.Admin) ||
                    context.User.HasClaim(c => c.Type == "section" && (
                        c.Value == Sections.Suppliers ||
                        c.Value == Sections.Purchases ||
                        c.Value == Sections.Products ||
                        c.Value == Sections.Inventory ||
                        c.Value == Sections.Sales))));

            options.AddPolicy("Query.Products", policy =>
                policy.RequireAssertion(context =>
                    context.User.IsInRole(StoreRoles.TenantOwner) ||
                    context.User.IsInRole(Roles.Admin) ||
                    context.User.HasClaim(c => c.Type == "section" && (
                        c.Value == Sections.Products ||
                        c.Value == Sections.Purchases ||
                        c.Value == Sections.Suppliers))));

            options.AddPolicy("Manage.Categories", policy =>
                policy.RequireAssertion(context =>
                    context.User.IsInRole(StoreRoles.TenantOwner) ||
                    context.User.IsInRole(Roles.Admin) ||
                    context.User.HasClaim(c => c.Type == "section" && (
                        c.Value == Sections.Categories ||
                        c.Value == Sections.Products))));

            options.AddPolicy("Manage.Suppliers", policy =>
                policy.RequireAssertion(context =>
                    context.User.IsInRole(StoreRoles.TenantOwner) ||
                    context.User.IsInRole(Roles.Admin) ||
                    context.User.HasClaim(c => c.Type == "section" && (
                        c.Value == Sections.Suppliers ||
                        c.Value == Sections.Purchases ||
                        c.Value == Sections.Products))));

            options.AddPolicy("Query.ProductStock", policy =>
                policy.RequireAssertion(context =>
                    context.User.IsInRole(StoreRoles.TenantOwner) ||
                    context.User.IsInRole(Roles.Admin) ||
                    context.User.HasClaim(c => c.Type == "section" && (
                        c.Value == Sections.Inventory ||
                        c.Value == Sections.Sales ||
                        c.Value == Sections.Products ||
                        c.Value == Sections.Purchases))));
        });

        return services;
    }
}
