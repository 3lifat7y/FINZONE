using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Infrastructure.Services;

/// <summary>
/// Resolves the authenticated user details from the current HTTP context claims.
/// </summary>
public class CurrentUserService : ICurrentUserService
{
    private readonly IHttpContextAccessor _httpContextAccessor;

    public CurrentUserService(IHttpContextAccessor httpContextAccessor)
    {
        _httpContextAccessor = httpContextAccessor;
    }

    public int? UserId
    {
        get
        {
            var userIdClaim = _httpContextAccessor.HttpContext?.User?.FindFirst(ClaimTypes.NameIdentifier)?.Value;
            return int.TryParse(userIdClaim, out var id) ? id : null;
        }
    }

    public string? Username => _httpContextAccessor.HttpContext?.User?.FindFirst(ClaimTypes.Name)?.Value;

    public string? Role => _httpContextAccessor.HttpContext?.User?.FindFirst(ClaimTypes.Role)?.Value;

    public Guid? TenantId
    {
        get
        {
            var tenantClaim = _httpContextAccessor.HttpContext?.User?.FindFirst("tenant_id")?.Value;
            return Guid.TryParse(tenantClaim, out var id) ? id : null;
        }
    }

    public Guid? SessionId
    {
        get
        {
            var sessionClaim = _httpContextAccessor.HttpContext?.User?.FindFirst("session_id")?.Value;
            return Guid.TryParse(sessionClaim, out var id) ? id : null;
        }
    }

    public Guid? MembershipId
    {
        get
        {
            var membershipClaim = _httpContextAccessor.HttpContext?.User?.FindFirst("membership_id")?.Value;
            return Guid.TryParse(membershipClaim, out var id) ? id : null;
        }
    }

    public bool IsAuthenticated => _httpContextAccessor.HttpContext?.User?.Identity?.IsAuthenticated ?? false;
}
