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
    decimal QuantitySold,
    decimal SellingPricePerUnit,
    decimal LineTotal,
    decimal? UnitPurchaseCost = null,
    decimal? LineProfit = null,
    decimal QuantityReturned = 0m,
    decimal NetQuantity = 0m,
    string? AttributesJson = null);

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
    bool HasUndeterminedCost = false,
    string? OrderType = null,
    string? Notes = null);

public record SalesReportInvoiceItemDto(
    int ProductId,
    string ProductName,
    decimal QuantitySold,
    decimal QuantityReturned,
    decimal NetQuantity,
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
    decimal TotalQuantitySold,
    decimal TotalQuantityReturned,
    decimal NetQuantitySold,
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
    decimal TotalUnitsSold,
    int InvoicesWithMissingCostCount,
    bool HasAnyUndeterminedCost,
    string ProfitStatusMessage,
    IReadOnlyList<SalesReportInvoiceDto> Invoices);
