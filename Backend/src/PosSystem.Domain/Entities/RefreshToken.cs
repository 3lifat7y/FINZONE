using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Represents a cryptographically hashed Refresh Token associated with a TerminalSession.
/// Plaintext tokens are NEVER stored in database records, logs, or receipts.
/// </summary>
public class RefreshToken : BaseEntity<Guid>
{
    public Guid TerminalSessionId { get; private set; }
    public int UserId { get; private set; }
    public Guid TenantId { get; private set; }
    public string TokenHash { get; private set; } = string.Empty; // SHA-256 of plaintext token
    public DateTime ExpiresUtc { get; private set; }
    public bool IsRevoked { get; private set; } = false;
    public string? RevokedReason { get; private set; }
    public DateTime? RevokedAtUtc { get; private set; }
    public Guid TokenFamilyId { get; private set; }
    public DateTime CreatedAtUtc { get; private set; } = DateTime.UtcNow;

    // Navigation property
    public virtual TerminalSession? TerminalSession { get; private set; }

    // EF Core parameterless constructor
    protected RefreshToken() { }

    public RefreshToken(Guid terminalSessionId, int userId, Guid tenantId, string tokenHash, DateTime expiresUtc, Guid tokenFamilyId)
    {
        if (terminalSessionId == Guid.Empty)
            throw new BusinessRuleValidationException("SESSION_ID_REQUIRED", "TerminalSessionId is required for refresh token.");
        if (string.IsNullOrWhiteSpace(tokenHash))
            throw new BusinessRuleValidationException("TOKEN_HASH_REQUIRED", "Token hash cannot be empty.");

        Id = Guid.NewGuid();
        TerminalSessionId = terminalSessionId;
        UserId = userId;
        TenantId = tenantId;
        TokenHash = tokenHash;
        ExpiresUtc = expiresUtc;
        TokenFamilyId = tokenFamilyId == Guid.Empty ? Guid.NewGuid() : tokenFamilyId;
        IsRevoked = false;
        CreatedAtUtc = DateTime.UtcNow;
    }

    public void Revoke(string reason)
    {
        if (IsRevoked)
            return;

        IsRevoked = true;
        RevokedReason = reason;
        RevokedAtUtc = DateTime.UtcNow;
    }

    public bool IsExpired(DateTime utcNow) => utcNow >= ExpiresUtc;
    public bool IsValid(DateTime utcNow) => !IsRevoked && !IsExpired(utcNow);
}
