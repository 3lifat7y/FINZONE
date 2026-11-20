namespace PosSystem.Application.Features.Purchases.DTOs;

public record PurchaseItemInputDto(
    int ProductId,
    int Quantity,
    decimal ActualPurchasePricePerUnit);

public record PurchaseInvoiceItemDto(
    int Id,
    int ProductId,
    string ProductName,
    int Quantity,
    decimal ActualPurchasePricePerUnit,
    decimal LineTotal,
    string? BarcodeNumber = null);

public record PurchaseInvoiceDto(
    int Id,
    string InvoiceNumber,
    int SupplierId,
    string SupplierName,
    DateTime InvoiceDate,
    decimal TotalAmount,
    string Status,
    DateTime? ReceivedAtUtc,
    DateTime? CancelledAtUtc,
    int? CancelledByUserId,
    string? CancellationReason,
    DateTime CreatedAtUtc,
    IReadOnlyList<PurchaseInvoiceItemDto> Items,
    int? RecordedByUserId = null,
    string? RecordedByUserName = null,
    int? ReceivedByUserId = null,
    string? ReceivedByUserName = null,
    string? CancelledByUserName = null);

public record PurchaseInvoiceSummaryDto(
    int Id,
    string InvoiceNumber,
    int SupplierId,
    string SupplierName,
    DateTime InvoiceDate,
    decimal TotalAmount,
    string Status,
    int TotalItemsCount,
    DateTime CreatedAtUtc,
    DateTime? LastModifiedAtUtc = null);
