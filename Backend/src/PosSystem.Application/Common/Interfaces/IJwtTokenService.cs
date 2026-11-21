using PosSystem.Domain.Entities;

namespace PosSystem.Application.Common.Interfaces;

/// <summary>
/// Service abstraction for issuing signed JWT tokens.
/// </summary>
public interface IJwtTokenService
{
    (string Token, DateTime ExpiresAtUtc) GenerateToken(AppUser user, IEnumerable<string>? sections = null, Guid? tenantId = null);
    (string Token, DateTime ExpiresAtUtc) GenerateSystemToken(AppUser? adminUser = null, Guid? tenantId = null);
    (string Token, DateTime ExpiresAtUtc) GenerateSessionToken(AppUser user, TenantMembership membership, TerminalSession session, IEnumerable<string>? sections = null);
}
