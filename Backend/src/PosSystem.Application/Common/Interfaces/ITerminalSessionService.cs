using PosSystem.Domain.Entities;

namespace PosSystem.Application.Common.Interfaces;

public interface ITerminalSessionService
{
    Task<TerminalSession> CreateSessionAsync(
        Guid tenantId,
        int userId,
        Guid membershipId,
        string deviceId,
        CancellationToken cancellationToken = default);

    Task<TerminalSession> GetSessionAsync(Guid sessionId, CancellationToken cancellationToken = default);

    Task LockSessionAsync(Guid sessionId, int requestingUserId, CancellationToken cancellationToken = default);

    Task UnlockSessionAsync(Guid sessionId, int requestingUserId, string pin, CancellationToken cancellationToken = default);

    Task RevokeSessionAsync(Guid sessionId, int requestingUserId, string reason, CancellationToken cancellationToken = default);

    Task<bool> ValidateSessionAsync(Guid sessionId, int expectedTokenVersion, int expectedSessionVersion, CancellationToken cancellationToken = default);
}
