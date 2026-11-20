namespace PosSystem.Application.Common.Interfaces;

/// <summary>
/// Abstraction for accessing authenticated user context.
/// </summary>
public interface ICurrentUserService
{
    int? UserId { get; }
    string? Username { get; }
    string? Role { get; }
    bool IsAuthenticated { get; }
}
