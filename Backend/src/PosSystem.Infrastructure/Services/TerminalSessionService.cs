using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Distributed;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Infrastructure.Services;

public class TerminalSessionService : ITerminalSessionService
{
    private readonly IApplicationDbContext _context;
    private readonly IPersonalPinService _pinService;
    private readonly IDistributedCache _cache;
    private readonly ITenantContext? _tenantContext;

    public TerminalSessionService(
        IApplicationDbContext context,
        IPersonalPinService pinService,
        IDistributedCache cache,
        ITenantContext? tenantContext = null)
    {
        _context = context;
        _pinService = pinService;
        _cache = cache;
        _tenantContext = tenantContext;
    }

    public async Task<TerminalSession> CreateSessionAsync(
        Guid tenantId,
        int userId,
        Guid membershipId,
        string deviceId,
        CancellationToken cancellationToken = default)
    {
        var session = new TerminalSession(tenantId, userId, membershipId, deviceId);
        _context.TerminalSessions.Add(session);
        await _context.SaveChangesAsync(cancellationToken);
        return session;
    }

    public async Task<TerminalSession> GetSessionAsync(Guid sessionId, CancellationToken cancellationToken = default)
    {
        var session = await _context.TerminalSessions
            .Include(s => s.TenantMembership)
            .FirstOrDefaultAsync(s => s.Id == sessionId, cancellationToken);

        if (session == null)
            throw new EntityNotFoundException("TerminalSession", sessionId);

        if (_tenantContext?.IsResolved == true && _tenantContext.TenantId.HasValue && _tenantContext.TenantId.Value != Guid.Empty)
        {
            if (session.TenantId != _tenantContext.TenantId.Value)
                throw new EntityNotFoundException("TerminalSession", sessionId);
        }

        return session;
    }

    public async Task LockSessionAsync(Guid sessionId, int requestingUserId, CancellationToken cancellationToken = default)
    {
        var session = await GetSessionAsync(sessionId, cancellationToken);

        if (session.UserId != requestingUserId)
            throw new BusinessRuleValidationException("UNAUTHORIZED_SESSION_ACCESS", "Cannot lock a session belonging to another operator.");

        session.Lock();

        // Enqueue Security Outbox Message for distributed Redis cache update
        _context.SecurityOutboxMessages.Add(new SecurityOutboxMessage(
            "SessionLocked",
            System.Text.Json.JsonSerializer.Serialize(new { SessionId = session.Id, Version = session.SessionVersion })));

        await _context.SaveChangesAsync(cancellationToken);

        // Fast-path local/distributed cache update
        await _cache.SetStringAsync(
            $"session:{sessionId}:locked",
            "true",
            new DistributedCacheEntryOptions { AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(30) },
            cancellationToken);
    }

    public async Task UnlockSessionAsync(Guid sessionId, int requestingUserId, string pin, CancellationToken cancellationToken = default)
    {
        var session = await GetSessionAsync(sessionId, cancellationToken);

        if (session.UserId != requestingUserId)
            throw new BusinessRuleValidationException("UNAUTHORIZED_SESSION_ACCESS", "Cannot unlock a session belonging to another operator.");

        if (!session.IsActive)
            throw new SessionTerminatedException("Cannot unlock a terminated or revoked session. Please log in with Phone and Password.");

        var membership = await _context.TenantMemberships
            .FirstOrDefaultAsync(m => m.Id == session.TenantMembershipId, cancellationToken);

        if (membership == null || !membership.IsActive || membership.Status != MembershipStatus.Active)
            throw new BusinessRuleValidationException("MEMBERSHIP_INACTIVE", "Membership is inactive or pending PIN enrollment.");

        var utcNow = DateTime.UtcNow;

        if (membership.IsLockedOut(utcNow))
        {
            var remainingMinutes = (int)Math.Ceiling((membership.LockoutEndUtc!.Value - utcNow).TotalMinutes);
            throw new BusinessRuleValidationException("MEMBERSHIP_LOCKED_OUT", $"Membership is locked due to multiple failed attempts. Try again in {remainingMinutes} minutes.");
        }

        bool isPinValid = _pinService.VerifyPin(
            pin,
            membership.PinHash ?? string.Empty,
            membership.PinSalt ?? string.Empty,
            membership.PepperVersion,
            membership.Iterations);

        if (!isPinValid)
        {
            membership.RecordFailedPinAttempt(utcNow);
            await _context.SaveChangesAsync(cancellationToken);

            if (membership.IsLockedOut(utcNow))
            {
                throw new BusinessRuleValidationException("MEMBERSHIP_LOCKED_OUT", "Too many failed PIN attempts. Account locked for 15 minutes.");
            }

            throw new BusinessRuleValidationException("INVALID_PIN", "Incorrect PIN.");
        }

        membership.ResetFailedPinAttempts();

        // Safeguard: If PinLength was null (legacy user), save the exact verified PIN length upon successful verification
        if (!membership.PinLength.HasValue && !string.IsNullOrWhiteSpace(pin))
        {
            var trimmedPin = pin.Trim();
            if (trimmedPin.Length >= 4 && trimmedPin.Length <= 6)
            {
                membership.UpdatePinLengthIfNull((byte)trimmedPin.Length);
            }
        }

        session.Unlock();

        _context.SecurityOutboxMessages.Add(new SecurityOutboxMessage(
            "SessionUnlocked",
            System.Text.Json.JsonSerializer.Serialize(new { SessionId = session.Id, Version = session.SessionVersion })));

        await _context.SaveChangesAsync(cancellationToken);

        // Remove locked key from cache
        await _cache.RemoveAsync($"session:{sessionId}:locked", cancellationToken);
    }

    public async Task RevokeSessionAsync(Guid sessionId, int requestingUserId, string reason, CancellationToken cancellationToken = default)
    {
        var session = await GetSessionAsync(sessionId, cancellationToken);

        if (session.UserId != requestingUserId)
        {
            var requestingMembership = await _context.TenantMemberships
                .FirstOrDefaultAsync(m => m.TenantId == session.TenantId && m.UserId == requestingUserId && m.IsActive, cancellationToken);

            var requestingUser = await _context.AppUsers
                .FirstOrDefaultAsync(u => u.Id == requestingUserId, cancellationToken);

            bool isStoreOwner = requestingMembership != null && (requestingMembership.Role == StoreRoles.TenantOwner || requestingMembership.Role == Roles.Admin);
            bool isSystemAdmin = requestingUser != null && requestingUser.Role == Roles.Admin;

            if (!isStoreOwner && !isSystemAdmin)
            {
                throw new BusinessRuleValidationException("UNAUTHORIZED_SESSION_REVOKE", "Cannot revoke a terminal session belonging to another operator.");
            }
        }

        session.Terminate(reason);

        // Revoke associated refresh tokens
        var tokens = await _context.RefreshTokens
            .Where(t => t.TerminalSessionId == sessionId && !t.IsRevoked)
            .ToListAsync(cancellationToken);

        foreach (var t in tokens)
        {
            t.Revoke(reason);
        }

        _context.SecurityOutboxMessages.Add(new SecurityOutboxMessage(
            "SessionRevoked",
            System.Text.Json.JsonSerializer.Serialize(new { SessionId = session.Id, Version = session.SessionVersion })));

        await _context.SaveChangesAsync(cancellationToken);

        // Set fast-path tombstone in Redis with 960s TTL (16 minutes)
        await _cache.SetStringAsync(
            $"session:{sessionId}:revoked",
            "true",
            new DistributedCacheEntryOptions { AbsoluteExpirationRelativeToNow = TimeSpan.FromSeconds(960) },
            cancellationToken);
    }

    public async Task<bool> ValidateSessionAsync(Guid sessionId, int expectedTokenVersion, int expectedSessionVersion, CancellationToken cancellationToken = default)
    {
        // 1. Fast-Path Negative Check in Cache
        var isRevokedCached = await _cache.GetStringAsync($"session:{sessionId}:revoked", cancellationToken);
        if (isRevokedCached == "true")
            return false;

        var isLockedCached = await _cache.GetStringAsync($"session:{sessionId}:locked", cancellationToken);
        if (isLockedCached == "true")
            return false;

        // 2. Authoritative SQL Primary check
        var session = await _context.TerminalSessions
            .AsNoTracking()
            .Include(s => s.TenantMembership)
            .FirstOrDefaultAsync(s => s.Id == sessionId, cancellationToken);

        if (session == null || !session.IsActive || session.IsLocked)
            return false;

        if (_tenantContext?.IsResolved == true && _tenantContext.TenantId.HasValue && _tenantContext.TenantId.Value != Guid.Empty)
        {
            if (session.TenantId != _tenantContext.TenantId.Value)
                return false;
        }

        // TerminalSession.SessionVersion increments monotonically on state transitions (Lock, Unlock, Terminate)
        // for distributed Redis/outbox event fencing. While the session remains active and unlocked, an operator's
        // authenticated token (issued at session inception) remains valid without requiring full re-authentication.
        if (expectedSessionVersion > session.SessionVersion)
            return false;

        var membership = session.TenantMembership;
        if (membership == null || !membership.IsActive || membership.Status != MembershipStatus.Active)
            return false;

        if (membership.TokenVersion != expectedTokenVersion)
            return false;

        return true;
    }
}
