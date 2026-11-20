namespace PosSystem.Application.Features.Sales.DTOs;

public record HistoricalSalesInvoiceDto(
    int Id,
    string InvoiceNumber,
    string InvoiceDateTimeLocal,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal RemainingAmount,
    string PaymentStatus,
    string? CustomerName,
    string? RecordedByUserName = null,
    decimal? Profit = null,
    bool HasUndeterminedCost = false);

public record SalesInvoicesListResponse(
    int TotalCount,
    decimal PeriodTotalAmount,
    IReadOnlyList<HistoricalSalesInvoiceDto> Invoices,
    decimal PeriodTotalProfit = 0m,
    int InvoicesWithMissingCostCount = 0,
    bool HasAnyUndeterminedCost = false);

public record SalesInvoiceItemDetailDto(
    int ProductId,
    string ProductName,
    int QuantitySold,
    decimal SellingPricePerUnit,
    decimal LineTotal,
    decimal? UnitPurchaseCost = null,
    decimal? LineProfit = null,
    int QuantityReturned = 0,
    int NetQuantity = 0);

public record SalesInvoiceDetailsDto(
    int Id,
    string InvoiceNumber,
    string InvoiceDateTimeLocal,
    decimal TotalAmount,
    decimal PaidAmount,
    decimal RemainingAmount,
    string Status,
    string PaymentStatus,
    string? CustomerName,
    IReadOnlyList<SalesInvoiceItemDetailDto> Items,
    string? CashierUserName = null,
    string? CashierPhoneNumber = null,
    int? CreatedByUserId = null,
    string? RecordedByUserName = null,
    int? CompletedByUserId = null,
    string? CompletedByUserName = null,
    int? LastModifiedByUserId = null,
    string? LastModifiedByUserName = null,
    decimal? TotalProfit = null,
    bool HasUndeterminedCost = false);

public record SalesReportInvoiceItemDto(
    int ProductId,
    string ProductName,
    int QuantitySold,
    int QuantityReturned,
    int NetQuantity,
    decimal SellingPricePerUnit,
    decimal? UnitPurchaseCost,
    decimal LineTotal,
    decimal? LineProfit,
    bool HasUndeterminedCost);

public record SalesReportInvoiceDto(
    int Id,
    string InvoiceNumber,
    string InvoiceDateTimeLocal,
    string? CustomerName,
    int ItemsCount,
    int TotalQuantitySold,
    int TotalQuantityReturned,
    int NetQuantitySold,
    decimal InvoiceTotal,
    decimal PaidAmount,
    decimal RemainingAmount,
    string PaymentStatus,
    decimal? Profit,
    bool HasUndeterminedCost,
    bool HasReturns,
    decimal TotalRefundAmount,
    IReadOnlyList<SalesReportInvoiceItemDto> Items);

public record SalesReportDto(
    string Period,
    string PeriodLabel,
    string StartDateCairo,
    string EndDateCairo,
    string GeneratedAtCairo,
    decimal TotalSalesAmount,
    decimal TotalCollectedAmount,
    decimal TotalOutstandingAmount,
    decimal TotalProfit,
    int TotalInvoicesCount,
    int TotalItemsCount,
    int TotalUnitsSold,
    int InvoicesWithMissingCostCount,
    bool HasAnyUndeterminedCost,
    string ProfitStatusMessage,
    IReadOnlyList<SalesReportInvoiceDto> Invoices);
