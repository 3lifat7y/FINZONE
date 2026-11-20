using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Api.Middleware;

/// <summary>
/// Resolves tenant identity from authoritative JWT claims and enforces anti-spoofing policies.
/// Must be registered immediately following UseAuthentication() and before UseAuthorization().
/// </summary>
public class TenantResolutionMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<TenantResolutionMiddleware> _logger;

    public const string TenantIdHeaderName = "X-Tenant-ID";

    public TenantResolutionMiddleware(
        RequestDelegate next,
        ILogger<TenantResolutionMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context, ITenantContext tenantContext)
    {
        var isAuthenticated = context.User?.Identity?.IsAuthenticated == true;
        var hasTenantHeader = context.Request.Headers.TryGetValue(TenantIdHeaderName, out var headerTenantValues);
        var headerTenantRaw = hasTenantHeader ? headerTenantValues.ToString().Trim() : null;

        if (isAuthenticated && context.User != null)
        {
            var tenantIdClaim = context.User.FindFirst("tenant_id")?.Value;
            var legacyTenantClaim = context.User.FindFirst("tenant")?.Value;

            if (!string.IsNullOrWhiteSpace(tenantIdClaim) && !string.IsNullOrWhiteSpace(legacyTenantClaim) &&
                !string.Equals(tenantIdClaim, legacyTenantClaim, StringComparison.OrdinalIgnoreCase))
            {
                _logger.LogWarning(
                    "Ambiguous tenant claims rejected: JWT contains conflicting 'tenant_id' ('{TenantId}') and 'tenant' ('{LegacyTenant}') claims. Path: {Path}",
                    tenantIdClaim, legacyTenantClaim, context.Request.Path);

                await RejectForbiddenAsync(
                    context,
                    "AMBIGUOUS_TENANT_CLAIMS",
                    "Conflicting tenant claims detected in authenticated token.");
                return;
            }

            var tenantClaimValue = !string.IsNullOrWhiteSpace(tenantIdClaim) ? tenantIdClaim : legacyTenantClaim;

            if (!string.IsNullOrWhiteSpace(tenantClaimValue) && Guid.TryParse(tenantClaimValue, out var jwtTenantId))
            {
                // Authenticated token contains authoritative tenant_id
                if (!string.IsNullOrWhiteSpace(headerTenantRaw))
                {
                    if (!Guid.TryParse(headerTenantRaw, out var headerTenantId) || headerTenantId != jwtTenantId)
                    {
                        _logger.LogWarning(
                            "Tenant spoofing rejected: Authenticated JWT tenant '{JwtTenant}' conflicts with header X-Tenant-ID '{HeaderTenant}'. Path: {Path}",
                            jwtTenantId, headerTenantRaw, context.Request.Path);

                        await RejectForbiddenAsync(
                            context,
                            "TENANT_SPOOFING_REJECTED",
                            "Supplied X-Tenant-ID header conflicts with the authoritative tenant identity established by your authenticated session.");
                        return;
                    }
                }

                tenantContext.SetTenant(jwtTenantId);
            }
            else
            {
                // Authenticated session without a tenant_id claim (pre-Phase 04 single-tenant user)
                if (!string.IsNullOrWhiteSpace(headerTenantRaw))
                {
                    _logger.LogWarning(
                        "Tenant header rejected: Authenticated user lacks verified tenant membership claim in JWT. Header X-Tenant-ID '{HeaderTenant}' cannot grant membership. Path: {Path}",
                        headerTenantRaw, context.Request.Path);

                    await RejectForbiddenAsync(
                        context,
                        "UNAUTHORIZED_TENANT_HEADER",
                        "Client-supplied tenant header is not authorized: your authenticated token does not contain a verified tenant membership claim.");
                    return;
                }

                tenantContext.SetUnresolved();
            }
        }
        else
        {
            // Unauthenticated request (public endpoints, health, swagger, login)
            tenantContext.SetUnresolved();
        }

        await _next(context);
    }

    private static async Task RejectForbiddenAsync(HttpContext context, string errorCode, string detail)
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        context.Response.ContentType = "application/problem+json";

        var problemDetails = new ProblemDetails
        {
            Status = StatusCodes.Status403Forbidden,
            Title = "Forbidden",
            Detail = detail,
            Instance = context.Request.Path
        };
        problemDetails.Extensions["code"] = errorCode;

        await context.Response.WriteAsJsonAsync(problemDetails);
    }
}
