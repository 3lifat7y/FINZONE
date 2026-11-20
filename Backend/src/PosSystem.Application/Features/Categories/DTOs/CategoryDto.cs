namespace PosSystem.Application.Features.Categories.DTOs;

/// <summary>
/// Data transfer object representing a merchandise category in Younes Perfumes & Cosmetics.
/// </summary>
public record CategoryDto(
    int Id,
    string Name,
    string? Description,
    DateTime CreatedAtUtc,
    DateTime? LastModifiedAtUtc);
