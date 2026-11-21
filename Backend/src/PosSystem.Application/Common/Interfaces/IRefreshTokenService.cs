using PosSystem.Domain.Entities;

namespace PosSystem.Application.Common.Interfaces;

public interface IRefreshTokenService
{
    string HashToken(string plaintextToken);
    string ComputeSha256Hash(string input);
    bool VerifyHash(string input, string expectedHash);

    (string PlaintextToken, RefreshToken Entity) CreateRefreshToken(
        Guid terminalSessionId,
        int userId,
        Guid tenantId,
        Guid? tokenFamilyId = null,
        int expiryDays = 30);

    Task<(string PlaintextToken, RefreshToken NewEntity)?> RotateRefreshTokenAsync(
        string plaintextToken,
        CancellationToken cancellationToken = default);

    Task RevokeTokenFamilyAsync(
        Guid tokenFamilyId,
        string reason,
        CancellationToken cancellationToken = default);

    Task RevokeSessionRefreshTokensAsync(
        Guid terminalSessionId,
        string reason,
        CancellationToken cancellationToken = default);
}
