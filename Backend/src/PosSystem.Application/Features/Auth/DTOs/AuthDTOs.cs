namespace PosSystem.Application.Features.Auth.DTOs;

public record LoginResponseDto(
    string Token,
    int UserId,
    string FullName,
    string PhoneNumber,
    string Role,
    IReadOnlyList<string> AssignedSections,
    DateTime ExpiresAtUtc,
    string Username = "",
    string? RefreshToken = null,
    Guid? TenantId = null,
    Guid? SessionId = null,
    bool RequiresPinEnrollment = false,
    IReadOnlyList<UserStoreDto>? AvailableStores = null,
    Guid? MembershipId = null
);

public record UserProfileDto(
    int Id,
    string FullName,
    string PhoneNumber,
    string Role,
    bool IsActive,
    IReadOnlyList<string> AssignedSections,
    DateTime CreatedAtUtc,
    string Username = ""
);

public record UserStoreDto(
    Guid TenantId,
    string StoreName,
    string Role,
    string Status,
    bool IsActive,
    Guid? MembershipId = null
);

public record SwitchStoreResponseDto(
    string AccessToken,
    string RefreshToken,
    DateTime ExpiresAtUtc,
    Guid TargetTenantId,
    Guid OperationId,
    Guid TargetSessionId
);

public record RecoverStoreSwitchResponseDto(
    string AccessToken,
    string RefreshToken,
    DateTime ExpiresAtUtc,
    Guid TargetTenantId,
    Guid OperationId,
    Guid TargetSessionId
);

public record RotateRefreshTokenResponseDto(
    string AccessToken,
    string RefreshToken,
    DateTime ExpiresAtUtc
);
