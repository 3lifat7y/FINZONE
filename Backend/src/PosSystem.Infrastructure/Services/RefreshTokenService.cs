using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Services;

public class RefreshTokenService : IRefreshTokenService
{
    private readonly IApplicationDbContext _context;

    public RefreshTokenService(IApplicationDbContext context)
    {
        _context = context;
    }

    public string HashToken(string plaintextToken)
    {
        if (string.IsNullOrWhiteSpace(plaintextToken))
            throw new ArgumentException("Plaintext token cannot be empty.", nameof(plaintextToken));

        var hashBytes = SHA256.HashData(Encoding.UTF8.GetBytes(plaintextToken));
        return Convert.ToHexString(hashBytes).ToLowerInvariant();
    }

    public string ComputeSha256Hash(string input) => HashToken(input);

    public bool VerifyHash(string input, string expectedHash)
    {
        if (string.IsNullOrWhiteSpace(input) || string.IsNullOrWhiteSpace(expectedHash))
            return false;

        var computed = HashToken(input);
        return CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(computed),
            Encoding.UTF8.GetBytes(expectedHash));
    }

    public (string PlaintextToken, RefreshToken Entity) CreateRefreshToken(
        Guid terminalSessionId,
        int userId,
        Guid tenantId,
        Guid? tokenFamilyId = null,
        int expiryDays = 30)
    {
        // 64 cryptographically secure random bytes = 512 bits
        var randomBytes = RandomNumberGenerator.GetBytes(64);
        var plaintextToken = Convert.ToBase64String(randomBytes)
            .Replace("+", "-")
            .Replace("/", "_")
            .TrimEnd('=');

        var tokenHash = HashToken(plaintextToken);
        var expiresUtc = DateTime.UtcNow.AddDays(expiryDays);
        var familyId = tokenFamilyId ?? Guid.NewGuid();

        var entity = new RefreshToken(
            terminalSessionId,
            userId,
            tenantId,
            tokenHash,
            expiresUtc,
            familyId);

        return (plaintextToken, entity);
    }

    public async Task<(string PlaintextToken, RefreshToken NewEntity)?> RotateRefreshTokenAsync(
        string plaintextToken,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(plaintextToken))
            return null;

        var tokenHash = HashToken(plaintextToken);

        var existingToken = await _context.RefreshTokens
            .FirstOrDefaultAsync(t => t.TokenHash == tokenHash, cancellationToken);

        if (existingToken == null)
            return null;

        var utcNow = DateTime.UtcNow;

        // Replay Attack Detection: If a revoked refresh token is presented again,
        // invalidate the entire token family and increment the membership TokenVersion!
        if (existingToken.IsRevoked)
        {
            await RevokeTokenFamilyAsync(
                existingToken.TokenFamilyId,
                "TokenFamilyReplayBreach",
                cancellationToken);

            var membership = await _context.TenantMemberships
                .FirstOrDefaultAsync(m => m.TenantId == existingToken.TenantId && m.UserId == existingToken.UserId, cancellationToken);

            if (membership != null)
            {
                membership.IncrementTokenVersion();
            }

            await _context.SaveChangesAsync(cancellationToken);
            return null;
        }

        if (existingToken.IsExpired(utcNow))
        {
            existingToken.Revoke("Expired");
            await _context.SaveChangesAsync(cancellationToken);
            return null;
        }

        // Normal rotation: atomically revoke presented token and mint new token in same family
        existingToken.Revoke("Rotated");

        var (newPlaintext, newEntity) = CreateRefreshToken(
            existingToken.TerminalSessionId,
            existingToken.UserId,
            existingToken.TenantId,
            existingToken.TokenFamilyId);

        _context.RefreshTokens.Add(newEntity);
        await _context.SaveChangesAsync(cancellationToken);

        return (newPlaintext, newEntity);
    }

    public async Task RevokeTokenFamilyAsync(
        Guid tokenFamilyId,
        string reason,
        CancellationToken cancellationToken = default)
    {
        var familyTokens = await _context.RefreshTokens
            .Where(t => t.TokenFamilyId == tokenFamilyId && !t.IsRevoked)
            .ToListAsync(cancellationToken);

        foreach (var token in familyTokens)
        {
            token.Revoke(reason);
        }

        await _context.SaveChangesAsync(cancellationToken);
    }

    public async Task RevokeSessionRefreshTokensAsync(
        Guid terminalSessionId,
        string reason,
        CancellationToken cancellationToken = default)
    {
        var tokens = await _context.RefreshTokens
            .Where(t => t.TerminalSessionId == terminalSessionId && !t.IsRevoked)
            .ToListAsync(cancellationToken);

        foreach (var token in tokens)
        {
            token.Revoke(reason);
        }

        await _context.SaveChangesAsync(cancellationToken);
    }
}
