namespace PosSystem.Application.Features.Suppliers.DTOs;

/// <summary>
/// Data transfer object representing a vendor/supplier in FINZONE POS.
/// </summary>
public record SupplierDto(
    int Id,
    string Name,
    string? ContactPerson,
    string? PhoneNumber,
    string? Address,
    DateTime CreatedAtUtc,
    DateTime? LastModifiedAtUtc);
