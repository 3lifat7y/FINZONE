using System.Globalization;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Sales.DTOs;
using PosSystem.Domain.Constants;

namespace PosSystem.Application.Features.Sales.Queries.GetSalesReport;

public record GetSalesReportQuery(
    string? Period = "daily",
    string? Date = null,
    string? StartDate = null,
    string? EndDate = null,
    int? Year = null,
    int? Month = null) : IRequest<SalesReportDto>;

public class GetSalesReportQueryHandler : IRequestHandler<GetSalesReportQuery, SalesReportDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ITimeZoneService _timeZoneService;
    private readonly ISalesVisibilityService _salesVisibilityService;

    public GetSalesReportQueryHandler(
        IApplicationDbContext context,
        ITimeZoneService timeZoneService,
        ISalesVisibilityService salesVisibilityService)
    {
        _context = context;
        _timeZoneService = timeZoneService;
        _salesVisibilityService = salesVisibilityService;
    }

    public async Task<SalesReportDto> Handle(GetSalesReportQuery request, CancellationToken cancellationToken)
    {
        var (startUtc, endUtc) = _timeZoneService.GetCairoPeriodUtcRange(
            request.Period,
            request.Date,
            request.StartDate,
            request.EndDate,
            request.Year,
            request.Month);

        var startCairo = _timeZoneService.ConvertToCairoLocal(startUtc);
        var endCairoExclusive = _timeZoneService.ConvertToCairoLocal(endUtc);
        var endCairoInclusive = endCairoExclusive.AddSeconds(-1);

        var normPeriod = (request.Period ?? "daily").Trim().ToLowerInvariant();
        var periodLabel = FormatPeriodLabel(normPeriod, startCairo, endCairoInclusive);

        var startDateCairoStr = startCairo.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var endDateCairoStr = endCairoInclusive.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var generatedAtCairoStr = _timeZoneService.FormatCairoLocal(DateTime.UtcNow, "yyyy-MM-dd hh:mm tt");

        // 1. Query Completed Sales Invoices in the selected period (Strict DEC-04: Exclude drafts & cancelled)
        var invoicesQuery = _context.SalesInvoices
            .AsNoTracking()
            .Where(i => i.Status == SalesInvoiceStatus.Completed &&
                        !i.IsDeleted &&
                        i.InvoiceDate >= startUtc &&
                        i.InvoiceDate < endUtc);

        // Apply server-enforced sales visibility authorization filter
        invoicesQuery = await _salesVisibilityService.ApplySalesFilterAsync(invoicesQuery, cancellationToken);

        var invoices = await invoicesQuery
            .Include(i => i.Customer)
            .Include(i => i.Items)
            .OrderByDescending(i => i.InvoiceDate)
            .ToListAsync(cancellationToken);

        var invoiceIds = invoices.Select(i => i.Id).ToList();

        // 2. Query Completed Returns associated with these invoices to account for returns accurately
        var returnItems = await _context.ReturnItems
            .AsNoTracking()
            .Include(ri => ri.Return)
            .Where(ri => invoiceIds.Contains(ri.Return!.SalesInvoiceId) && !ri.Return.IsDeleted)
            .ToListAsync(cancellationToken);

        var returnsByItem = returnItems
            .GroupBy(ri => ri.SalesInvoiceItemId)
            .ToDictionary(g => g.Key, g => g.Sum(x => x.QuantityReturned));

        var refundsByInvoice = returnItems
            .GroupBy(ri => ri.Return!.SalesInvoiceId)
            .ToDictionary(g => g.Key, g => g.Sum(x => x.LineTotalRefund));

        // 3. Query Payments collected during the selected reporting period (Section 5)
        var paymentsQuery = _context.SalePayments
            .AsNoTracking()
            .Where(p => p.PaymentDateTimeUtc >= startUtc &&
                        p.PaymentDateTimeUtc < endUtc &&
                        !p.SalesInvoice!.IsDeleted &&
                        p.SalesInvoice.Status == SalesInvoiceStatus.Completed);

        var effectiveScope = await _salesVisibilityService.GetEffectiveScopeAsync(cancellationToken);
        if (effectiveScope == SalesVisibilityScope.OwnSalesOnly)
        {
            paymentsQuery = paymentsQuery.Where(p => invoiceIds.Contains(p.SalesInvoiceId));
        }

        var totalCollectedAmount = await paymentsQuery.SumAsync(p => p.Amount, cancellationToken);

        // 4. Calculate invoice row items and profit per invoice
        var invoiceDtos = new List<SalesReportInvoiceDto>();

        foreach (var inv in invoices)
        {
            var itemDtos = new List<SalesReportInvoiceItemDto>();
            var invoiceHasUndeterminedCost = false;

            foreach (var item in inv.Items)
            {
                var returnedQty = returnsByItem.GetValueOrDefault(item.Id, 0m);
                var netQty = Math.Max(0m, item.QuantitySold - returnedQty);
                var lineTotal = netQty * item.SellingPricePerUnit;
                var hasMissingCost = !item.UnitPurchaseCost.HasValue;

                if (hasMissingCost)
                {
                    invoiceHasUndeterminedCost = true;
                }

                decimal? lineProfit = null;
                if (!hasMissingCost && item.UnitPurchaseCost.HasValue)
                {
                    lineProfit = (item.SellingPricePerUnit - item.UnitPurchaseCost.Value) * netQty;
                }

                itemDtos.Add(new SalesReportInvoiceItemDto(
                    item.ProductId,
                    item.ProductNameSnapshot,
                    item.QuantitySold,
                    returnedQty,
                    netQty,
                    item.SellingPricePerUnit,
                    item.UnitPurchaseCost,
                    lineTotal,
                    lineProfit,
                    hasMissingCost));
            }

            var totalQtySold = itemDtos.Sum(x => x.QuantitySold);
            var totalQtyReturned = itemDtos.Sum(x => x.QuantityReturned);
            var netQtySold = itemDtos.Sum(x => x.NetQuantity);
            var refundAmount = refundsByInvoice.GetValueOrDefault(inv.Id, 0m);
            var effectiveInvoiceTotal = Math.Max(0m, inv.TotalAmount - refundAmount);

            decimal? invoiceProfit = null;
            if (!invoiceHasUndeterminedCost)
            {
                invoiceProfit = itemDtos.Sum(x => x.LineProfit ?? 0m);
            }

            invoiceDtos.Add(new SalesReportInvoiceDto(
                inv.Id,
                inv.InvoiceNumber,
                _timeZoneService.FormatCairoLocal(inv.InvoiceDate),
                inv.Customer?.Name,
                itemDtos.Count,
                totalQtySold,
                totalQtyReturned,
                netQtySold,
                effectiveInvoiceTotal,
                inv.PaidAmount,
                inv.RemainingAmount,
                inv.PaymentStatus,
                invoiceProfit,
                invoiceHasUndeterminedCost,
                totalQtyReturned > 0,
                refundAmount,
                itemDtos));
        }

        // 5. Aggregate Summary Figures
        var totalSalesAmount = invoiceDtos.Sum(i => i.InvoiceTotal);
        var totalOutstandingAmount = invoices.Sum(i => i.RemainingAmount);
        var totalUnitsSold = invoiceDtos.Sum(i => i.NetQuantitySold);
        var missingCostCount = invoiceDtos.Count(i => i.HasUndeterminedCost);
        var hasAnyUndeterminedCost = missingCostCount > 0;

        // Sum verified profit of invoices with known historical costs
        var totalProfit = invoiceDtos
            .Where(i => !i.HasUndeterminedCost && i.Profit.HasValue)
            .Sum(i => i.Profit!.Value);

        string profitStatusMessage;
        if (missingCostCount == 0)
        {
            profitStatusMessage = "تم احتساب إجمالي الأرباح بدقة 100% استناداً إلى تكلفة الشراء الفعلية المجمدة وقت كل عملية بيع.";
        }
        else
        {
            profitStatusMessage = $"تم احتساب الأرباح بدقة للفواتير الموثقة ({invoiceDtos.Count - missingCostCount} فاتورة). تنبيه: يوجد {missingCostCount} فاتورة سابقة تفتقر لسجل التكلفة التاريخي تم استبعادها منعاً للتقدير الجزافي.";
        }

        return new SalesReportDto(
            normPeriod,
            periodLabel,
            startDateCairoStr,
            endDateCairoStr,
            generatedAtCairoStr,
            totalSalesAmount,
            totalCollectedAmount,
            totalOutstandingAmount,
            totalProfit,
            invoiceDtos.Count,
            invoiceDtos.Sum(i => i.ItemsCount),
            totalUnitsSold,
            missingCostCount,
            hasAnyUndeterminedCost,
            profitStatusMessage,
            invoiceDtos);
    }

    private static string FormatPeriodLabel(string normPeriod, DateTime startCairo, DateTime endCairo)
    {
        return normPeriod switch
        {
            "daily" => $"اليومي ({startCairo:yyyy-MM-dd})",
            "weekly" => $"الأسبوعي ({startCairo:yyyy-MM-dd} إلى {endCairo:yyyy-MM-dd})",
            "monthly" => $"الشهري ({startCairo:MMMM yyyy})",
            "custom" => $"فترة مخصصة (من {startCairo:yyyy-MM-dd} إلى {endCairo:yyyy-MM-dd})",
            _ => $"الفترة ({startCairo:yyyy-MM-dd})"
        };
    }
}
