namespace PosSystem.Application.Features.Users.DTOs;

public record UserSummaryDto(
    int Id,
    string FullName,
    string PhoneNumber,
    string Role,
    bool IsActive,
    IReadOnlyList<string> AssignedSections,
    DateTime CreatedAtUtc,
    string Username = "",
    string SalesVisibilityScope = "OwnSalesOnly"
);

public record UserListResponseDto(
    int TotalCount,
    IReadOnlyList<UserSummaryDto> Items,
    int PageNumber,
    int PageSize
);

public record SectionMetadataDto(
    string Key,
    string Title,
    string Description
);
