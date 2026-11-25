namespace PosSystem.Application.Features.Inventory.DTOs;

public record InventoryBatchDto(
    int Id,
    int ProductId,
    string ProductName,
    string BatchNumber,
    DateTime? ExpiryDate,
    decimal InitialQuantity,
    decimal RemainingQuantity,
    int PurchaseInvoiceId,
    DateTime ReceivedAtUtc,
    int? DaysUntilExpiry = null,
    bool IsExpired = false);

public record InventorySerialUnitDto(
    int Id,
    int ProductId,
    string ProductName,
    string SerialNumber,
    string? Imei,
    string Status,
    int? PurchaseInvoiceId,
    int? SalesInvoiceId,
    int? CustomerId,
    string? CustomerName,
    DateTime? WarrantyStartUtc,
    DateTime? WarrantyExpiryUtc,
    string? Notes);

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
    decimal AvailableQuantity,
    DateTime LastUpdatedUtc,
    int? ProductVariantId = null,
    string? VariantSku = null,
    string? VariantSize = null,
    string? VariantColor = null,
    string? VariantColorHex = null,
    DateTime? NearestExpiryDate = null,
    int ActiveBatchesCount = 0,
    int InStockSerialsCount = 0,
    bool IsService = false);

public record ProductStockDto(
    int ProductId,
    string ProductName,
    decimal AvailableQuantity,
    DateTime LastUpdatedUtc,
    IReadOnlyList<InventoryBatchDto>? Batches = null,
    IReadOnlyList<InventorySerialUnitDto>? SerialUnits = null,
    IReadOnlyList<InventoryItemDto>? VariantStocks = null);
