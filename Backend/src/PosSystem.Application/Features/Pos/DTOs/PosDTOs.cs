namespace PosSystem.Application.Features.Pos.DTOs;

public record DraftItemInput(
    int ProductId,
    decimal QuantitySold,
    string? AttributesJson = null,
    decimal? UnitSellingPriceOverride = null,
    int? ProductVariantId = null,
    string? SerialNumber = null,
    string? BatchNumber = null,
    decimal? UnitRate = null);

public record PaymentInput(decimal Amount, string PaymentMethod);

public record SalesInvoiceDraftItemDto(
    int ProductId,
    string ProductName,
    decimal QuantitySold,
    decimal SellingPricePerUnit,
    decimal LineTotal,
    string? BarcodeNumber = null,
    string? AttributesJson = null,
    int? ProductVariantId = null,
    string? SerialNumber = null,
    string? BatchNumber = null,
    decimal? UnitRate = null);

public record SalesInvoiceDraftDto(
    int Id,
    string InvoiceNumber,
    int? CustomerId,
    string? CustomerName,
    decimal TotalAmount,
    IReadOnlyList<SalesInvoiceDraftItemDto> Items,
    DateTime CreatedAtUtc,
    string? CustomerPhoneNumber = null,
    string? OrderType = null,
    string? Notes = null);

public record SalesInvoiceDraftSummaryDto(
    int Id,
    string InvoiceNumber,
    int? CustomerId,
    string? CustomerName,
    decimal TotalAmount,
    int TotalItems,
    DateTime CreatedAtUtc,
    string? OrderType = null);

public record CompleteSaleResultDto(
    int Id,
    string InvoiceNumber,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal RemainingAmount,
    string Status,
    string PaymentStatus,
    DateTime CompletedAtUtc);

public record AddPaymentDto(
    decimal Amount,
    string PaymentMethod);

public record PaymentResultDto(
    int PaymentId,
    int InvoiceId,
    decimal Amount,
    string PaymentMethod,
    decimal PaidAmount,
    decimal RemainingAmount,
    string PaymentStatus);

/// <summary>
/// Simple Sales Receipt DTO containing strictly the 9 approved fields (Decision 07).
/// Cashier details, customer details, and payment method breakdowns are strictly omitted.
/// </summary>
public record SimpleSalesReceiptDto(
    string StoreName,
    string InvoiceNumber,
    string DateTimeLocal,
    IReadOnlyList<ReceiptItemDto> Items,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal RemainingAmount,
    string? OrderType = null,
    string? Notes = null);

public record ReceiptItemDto(
    string ProductName,
    decimal Quantity,
    decimal UnitSellingPrice,
    string? AttributesJson = null);

public record DailySalesSummaryDto(
    string DateLocal,
    decimal TotalSalesAmount,
    decimal TotalPaidAmount,
    decimal TotalRemainingAmount,
    int TotalInvoicesCount,
    decimal CashPaymentsTotal,
    decimal ElectronicWalletPaymentsTotal,
    decimal? TotalCost = null,
    decimal? TotalProfit = null,
    decimal? ProfitMarginPercentage = null);

public record LowStockAlertItemDto(
    int ProductId,
    string ProductName,
    decimal AvailableQuantity,
    string? CategoryName,
    string? SupplierName,
    decimal SellingPrice);

public record SalesInvoiceSummaryDto(
    int Id,
    string InvoiceNumber,
    DateTime InvoiceDateUtc,
    string DateTimeLocal,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal RemainingAmount,
    string Status,
    string PaymentStatus,
    string CashierName,
    string? CustomerName);
