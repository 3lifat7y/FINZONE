namespace PosSystem.Application.Features.Inventory.DTOs;

public record InventoryItemDto(
    int Id,
    int ProductId,
    string ProductName,
    string? BarcodeNumber,
    int? CategoryId,
    string? CategoryName,
    int? SupplierId,
    string? SupplierName,
    decimal SellingPrice,
    int AvailableQuantity,
    DateTime LastUpdatedUtc);

public record ProductStockDto(
    int ProductId,
    string ProductName,
    int AvailableQuantity,
    DateTime LastUpdatedUtc);
