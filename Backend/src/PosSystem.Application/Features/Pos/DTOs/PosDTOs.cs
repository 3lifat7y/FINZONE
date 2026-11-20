namespace PosSystem.Application.Features.Pos.DTOs;

public record DraftItemInput(int ProductId, int QuantitySold);

public record PaymentInput(decimal Amount, string PaymentMethod);

public record SalesInvoiceDraftItemDto(
    int ProductId,
    string ProductName,
    int QuantitySold,
    decimal SellingPricePerUnit,
    decimal LineTotal,
    string? BarcodeNumber = null);

public record SalesInvoiceDraftDto(
    int Id,
    string InvoiceNumber,
    int? CustomerId,
    string? CustomerName,
    decimal TotalAmount,
    IReadOnlyList<SalesInvoiceDraftItemDto> Items,
    DateTime CreatedAtUtc,
    string? CustomerPhoneNumber = null);

public record SalesInvoiceDraftSummaryDto(
    int Id,
    string InvoiceNumber,
    int? CustomerId,
    string? CustomerName,
    decimal TotalAmount,
    int TotalItems,
    DateTime CreatedAtUtc);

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
    decimal RemainingAmount);

public record ReceiptItemDto(
    string ProductName,
    int Quantity,
    decimal UnitSellingPrice);

public record DailySalesSummaryDto(
    string DateLocal,
    decimal TotalSalesAmount,
    decimal TotalPaidAmount,
    decimal TotalRemainingAmount,
    int TotalInvoicesCount,
    decimal CashPaymentsTotal,
    decimal ElectronicWalletPaymentsTotal);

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
