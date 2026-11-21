using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.OpenApi;
using PosSystem.Api.Middleware;
using PosSystem.Application;
using PosSystem.Infrastructure;
using PosSystem.Infrastructure.Persistence;
using Serilog;
using System.IO.Compression;

var builder = WebApplication.CreateBuilder(args);

// Configure Serilog
builder.Host.UseSerilog((context, services, configuration) => configuration
    .ReadFrom.Configuration(context.Configuration)
    .ReadFrom.Services(services)
    .Enrich.FromLogContext());

// Safe Startup Diagnostics for Hosting Environment Variables
var connString = builder.Configuration.GetConnectionString("DefaultConnection");
var jwtSecret = builder.Configuration["Jwt:SecretKey"];
var adminPhone = builder.Configuration["ADMIN_PHONE_NUMBER"];
var adminPass = builder.Configuration["ADMIN_PASSWORD"];

var hasConnString = !string.IsNullOrWhiteSpace(connString);
var hasJwtSecret = !string.IsNullOrWhiteSpace(jwtSecret);
var isJwtSecretStrong = hasJwtSecret && jwtSecret!.Length >= 32 && !jwtSecret.Contains("DefaultDevSecretKey");
var hasAdminPhone = !string.IsNullOrWhiteSpace(adminPhone);
var hasAdminPass = !string.IsNullOrWhiteSpace(adminPass);

Log.Information(
    "Hosting Configuration Status => ConnectionStrings__DefaultConnection: {DbStatus}, Jwt__SecretKey: {JwtStatus}, ADMIN_PHONE_NUMBER: {PhoneStatus}, ADMIN_PASSWORD: {PassStatus}",
    hasConnString ? "Configured" : "MISSING",
    hasJwtSecret ? (isJwtSecretStrong ? "Configured (Valid)" : "Configured (WEAK/INVALID: must be at least 32 characters)") : "MISSING",
    hasAdminPhone ? "Configured" : "MISSING",
    hasAdminPass ? "Configured" : "MISSING");

// Strict validation in Production
if (builder.Environment.IsProduction())
{
    if (!hasConnString)
    {
        throw new InvalidOperationException(
            "Production database connection string is missing or empty. Please ensure the 'ConnectionStrings__DefaultConnection' environment variable is configured in the hosting control panel.");
    }

    if (!hasJwtSecret || !isJwtSecretStrong)
    {
        throw new InvalidOperationException(
            "Production JWT signing key is missing or invalid. Please ensure the 'Jwt__SecretKey' environment variable is configured in the hosting control panel with at least 32 characters.");
    }

    if (!hasAdminPhone)
    {
        throw new InvalidOperationException(
            "Production initial Admin phone number is missing. Please ensure the 'ADMIN_PHONE_NUMBER' environment variable is configured in the hosting control panel.");
    }

    if (!hasAdminPass)
    {
        throw new InvalidOperationException(
            "Production initial Admin password is missing. Please ensure the 'ADMIN_PASSWORD' environment variable is configured in the hosting control panel.");
    }
}

// Add Clean Architecture project layers
builder.Services.AddApplicationServices();
builder.Services.AddInfrastructureServices(builder.Configuration, builder.Environment);

// Configure Gzip & Brotli Response Compression for high-throughput lightweight payloads
builder.Services.AddResponseCompression(options =>
{
    options.EnableForHttps = true;
    options.Providers.Add<BrotliCompressionProvider>();
    options.Providers.Add<GzipCompressionProvider>();
});
builder.Services.Configure<BrotliCompressionProviderOptions>(options =>
{
    options.Level = CompressionLevel.Fastest;
});
builder.Services.Configure<GzipCompressionProviderOptions>(options =>
{
    options.Level = CompressionLevel.Fastest;
});

// Add Presentation layer
builder.Services.AddRouting(options => options.LowercaseUrls = true);
builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();

// Configure Swagger / OpenAPI with JWT Bearer support
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "Younes Perfumes & Cosmetics POS API",
        Version = "v1",
        Description = "Backend REST API for Younes Perfumes & Cosmetics POS & Inventory System."
    });

    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "Bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Enter JWT Bearer token format: Bearer {your token}"
    });

    options.AddSecurityRequirement(_ => new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecuritySchemeReference("Bearer"),
            new List<string>()
        }
    });
});

// Configure CORS
builder.Services.AddCors(options =>
{
    options.AddPolicy("DefaultCorsPolicy", policy =>
    {
        var configuredOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>();
        var defaultOrigins = builder.Environment.IsProduction()
            ? new[] { "https://younespos.runasp.net" }
            : new[]
            {
                "http://localhost:4200",
                "https://localhost:4200",
                "http://localhost:3000",
                "http://localhost:5173"
            };

        var origins = (configuredOrigins != null && configuredOrigins.Length > 0)
            ? configuredOrigins
            : defaultOrigins;

        policy.WithOrigins(origins.Select(o => o.TrimEnd('/')).Distinct().ToArray())
              .WithMethods("GET", "POST", "PUT", "DELETE", "OPTIONS", "HEAD")
              .WithHeaders("Content-Type", "Authorization", "X-Requested-With", "Accept", "Origin")
              .AllowAnyHeader()
              .AllowCredentials();
    });
});

// Configure Rate Limiting for Auth Endpoints
var authPermitLimit = builder.Configuration.GetValue<int?>("RateLimiting:AuthPermitLimit")
    ?? (builder.Environment.IsProduction() ? 15 : 10_000);
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("AuthRateLimit", httpContext =>
        System.Threading.RateLimiting.RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            factory: _ => new System.Threading.RateLimiting.FixedWindowRateLimiterOptions
            {
                PermitLimit = authPermitLimit,
                Window = TimeSpan.FromMinutes(1),
                QueueProcessingOrder = System.Threading.RateLimiting.QueueProcessingOrder.OldestFirst,
                QueueLimit = 0
            }));
});

var app = builder.Build();

// Forwarded Headers for IIS / Reverse Proxy (enables proper client IP for rate limiting and HTTPS detection)
app.UseForwardedHeaders(new ForwardedHeadersOptions
{
    ForwardedHeaders = Microsoft.AspNetCore.HttpOverrides.ForwardedHeaders.XForwardedFor | Microsoft.AspNetCore.HttpOverrides.ForwardedHeaders.XForwardedProto
});

// Global Exception Handling RFC 7807 ProblemDetails
app.UseMiddleware<GlobalExceptionHandlerMiddleware>();

// Response Compression for lightweight API payloads
app.UseResponseCompression();

// Serilog Request Logging
app.UseSerilogRequestLogging();

// Swagger configuration (Development, Testing, or explicitly enabled in Production via configuration)
var enableSwagger = builder.Configuration.GetValue<bool?>("Swagger:Enabled")
    ?? (app.Environment.IsDevelopment() || app.Environment.IsEnvironment("Testing"));

if (enableSwagger)
{
    app.UseSwagger();
    app.UseSwaggerUI(c =>
    {
        c.SwaggerEndpoint("/swagger/v1/swagger.json", "Younes Perfumes & Cosmetics POS API v1");
        c.RoutePrefix = "swagger";
    });
}

// CORS middleware must execute before HttpsRedirection and endpoints to ensure preflight OPTIONS requests are handled without redirection
app.UseCors("DefaultCorsPolicy");

if (!app.Environment.IsDevelopment())
{
    app.UseHttpsRedirection();
}

app.UseRateLimiter();

app.UseAuthentication();
app.UseMiddleware<TenantResolutionMiddleware>();
app.UseMiddleware<TerminalSessionMiddleware>();
app.UseAuthorization();

// Root endpoint confirming backend online status
app.MapGet("/", () => Results.Ok(new
{
    name = "Younes Perfumes & Cosmetics POS API",
    status = "Online",
    environment = app.Environment.EnvironmentName,
    timestamp = DateTime.UtcNow,
    documentation = "/swagger",
    health = "/api/health"
}));

app.MapControllers();

// Database initialization & seeding
using (var scope = app.Services.CreateScope())
{
    var initializer = scope.ServiceProvider.GetRequiredService<ApplicationDbContextInitializer>();
    try
    {
        await initializer.InitializeAsync();
        await initializer.SeedAsync();
    }
    catch (Exception ex)
    {
        var logger = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();
        logger.LogWarning(ex, "Could not run database migrations on startup. Ensure SQL Server is accessible.");
    }
}

app.Run();

// Required for WebApplicationFactory in integration test suite
public partial class Program { }
