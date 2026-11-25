using PosSystem.Application.Features.Auth.DTOs;

namespace PosSystem.Application.Features.Onboarding.Models;

public record TenantProvisioningResultDto(
    string Token,
    string RefreshToken,
    DateTime ExpiresAtUtc,
    Guid TenantId,
    string TenantName,
    string TenantSlug,
    int UserId,
    string FullName,
    string PhoneNumber,
    string Role,
    IReadOnlyList<string> AssignedSections,
    Guid SessionId,
    IReadOnlyList<UserStoreDto> AvailableStores,
    string Currency = "EGP",
    string Timezone = "Africa/Cairo"
);
