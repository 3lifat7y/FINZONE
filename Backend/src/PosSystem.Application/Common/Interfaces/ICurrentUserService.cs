namespace PosSystem.Application.Common.Interfaces;

/// <summary>
/// Abstraction for accessing authenticated user context.
/// </summary>
public interface ICurrentUserService
{
    int? UserId { get; }
    string? Username { get; }
    string? Role { get; }
    Guid? TenantId { get; }
    Guid? SessionId { get; }
    Guid? MembershipId { get; }
    bool IsAuthenticated { get; }
}
