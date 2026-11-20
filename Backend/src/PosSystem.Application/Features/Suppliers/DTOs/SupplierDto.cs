namespace PosSystem.Application.Features.Suppliers.DTOs;

/// <summary>
/// Data transfer object representing a vendor/supplier in Younes Perfumes & Cosmetics.
/// </summary>
public record SupplierDto(
    int Id,
    string Name,
    string? ContactPerson,
    string? PhoneNumber,
    string? Address,
    DateTime CreatedAtUtc,
    DateTime? LastModifiedAtUtc);
