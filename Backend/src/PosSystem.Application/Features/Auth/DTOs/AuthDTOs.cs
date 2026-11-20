namespace PosSystem.Application.Features.Auth.DTOs;

public record LoginResponseDto(
    string Token,
    int UserId,
    string FullName,
    string PhoneNumber,
    string Role,
    IReadOnlyList<string> AssignedSections,
    DateTime ExpiresAtUtc,
    string Username = ""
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
