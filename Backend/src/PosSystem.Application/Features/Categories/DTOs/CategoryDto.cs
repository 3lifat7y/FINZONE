namespace PosSystem.Application.Features.Categories.DTOs;

/// <summary>
/// Data transfer object representing a merchandise category in FINZONE POS.
/// </summary>
public record CategoryDto(
    int Id,
    string Name,
    string? Description,
    DateTime CreatedAtUtc,
    DateTime? LastModifiedAtUtc);
