namespace PosSystem.Application.Features.Returns.DTOs;

public record ReturnableInvoiceLookupDto(
    int SalesInvoiceId,
    string InvoiceNumber,
    DateTime InvoiceDate,
    int? CustomerId,
    string? CustomerName,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal RemainingAmount,
    string Status,
    string PaymentStatus,
    List<ReturnableInvoiceItemDto> Items,
    int DaysSinceSale = 0,
    bool IsReturnWindowExpired = false,
    int ReturnWindowDays = 14);

public record ReturnableInvoiceItemDto(
    int SalesInvoiceItemId,
    int ProductId,
    string ProductName,
    decimal QuantitySold,
    decimal PreviouslyReturnedQuantity,
    decimal EligibleQuantity,
    decimal SellingPricePerUnit,
    decimal LineTotal,
    int? ProductVariantId = null,
    string? VariantLabel = null,
    string? SerialNumber = null,
    string? BatchNumber = null,
    bool IsMenuDish = false,
    bool IsColdChain = false,
    bool RequiresSerial = false);

public record ProcessReturnItemInput(
    int SalesInvoiceItemId,
    decimal QuantityReturned,
    int? ProductVariantId = null,
    string? SerialNumber = null,
    string? Disposition = null);

public record SaleReturnResultDto(
    int ReturnId,
    string ReturnNumber,
    int SalesInvoiceId,
    string SalesInvoiceNumber,
    decimal TotalRefundAmount,
    decimal CashRefundAmount,
    decimal BalanceReductionAmount,
    string RefundPaymentMethod,
    DateTime ReturnDateUtc,
    int RestoredItemsCount,
    string? Reason);

public record ReturnSummaryDto(
    int Id,
    string ReturnNumber,
    int SalesInvoiceId,
    string SalesInvoiceNumber,
    DateTime ReturnDateUtc,
    decimal TotalRefundAmount,
    string RefundPaymentMethod,
    string? Reason,
    string ProcessedByUserName,
    int ItemsCount);

public record ReturnsListResponse(
    List<ReturnSummaryDto> Items,
    int TotalCount,
    int Page,
    int PageSize,
    int TotalPages);

public record ReturnDetailsDto(
    int Id,
    string ReturnNumber,
    int SalesInvoiceId,
    string SalesInvoiceNumber,
    DateTime ReturnDateUtc,
    decimal TotalRefundAmount,
    string RefundPaymentMethod,
    string? Reason,
    int ProcessedByUserId,
    string ProcessedByUserName,
    List<ReturnItemDetailsDto> Items);

public record ReturnItemDetailsDto(
    int Id,
    int SalesInvoiceItemId,
    int ProductId,
    string ProductNameSnapshot,
    decimal QuantityReturned,
    decimal UnitRefundPrice,
    decimal LineTotalRefund,
    int? ProductVariantId = null,
    string? SerialNumber = null,
    string Disposition = "Restock",
    bool RestockToInventory = true);

public record ReturnReceiptDto(
    string StoreName,
    string StoreSubtitle,
    string ReceiptTitle,
    string ReturnNumber,
    string OriginalInvoiceNumber,
    string ReturnDateTimeCairo,
    string CashierName,
    string RefundPaymentMethod,
    string? Reason,
    List<ReturnReceiptItemDto> Items,
    decimal TotalRefundAmount,
    decimal RemainingInvoiceBalance);

public record ReturnReceiptItemDto(
    string ProductName,
    decimal QuantityReturned,
    decimal UnitRefundPrice,
    decimal LineTotalRefund);
