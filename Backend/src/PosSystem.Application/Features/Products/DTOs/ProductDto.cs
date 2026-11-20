namespace PosSystem.Application.Features.Products.DTOs;

/// <summary>
/// Data transfer object representing a catalog product in Younes Perfumes & Cosmetics.
/// </summary>
public record ProductDto(
    int Id,
    string Name,
    int? CategoryId,
    string? CategoryName,
    int? SupplierId,
    string? SupplierName,
    decimal DefaultPurchasePrice,
    decimal SellingPrice,
    string? BarcodeNumber,
    DateTime CreatedAtUtc,
    DateTime? LastModifiedAtUtc,
    string? BarcodeFormat = null,
    string? BarcodeSource = null);
