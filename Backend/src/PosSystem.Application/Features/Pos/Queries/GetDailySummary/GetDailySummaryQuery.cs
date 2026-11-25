using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Pos.Queries.GetSimpleReceipt;
using PosSystem.Domain.Constants;

namespace PosSystem.Application.Features.Pos.Queries.GetDailySummary;

public record GetDailySummaryQuery : IRequest<DailySalesSummaryDto>;

public class GetDailySummaryQueryHandler : IRequestHandler<GetDailySummaryQuery, DailySalesSummaryDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ISalesVisibilityService _salesVisibilityService;
    private readonly ICurrentUserService _currentUserService;
    private readonly ITimeZoneService? _timeZoneService;

    public GetDailySummaryQueryHandler(
        IApplicationDbContext context,
        ISalesVisibilityService salesVisibilityService,
        ICurrentUserService currentUserService,
        ITimeZoneService? timeZoneService = null)
    {
        _context = context;
        _salesVisibilityService = salesVisibilityService;
        _currentUserService = currentUserService;
        _timeZoneService = timeZoneService;
    }

    public async Task<DailySalesSummaryDto> Handle(GetDailySummaryQuery request, CancellationToken cancellationToken)
    {
        var cairoZone = _timeZoneService?.GetCairoTimeZone() ?? GetSimpleReceiptQueryHandler.GetCairoTimeZone();
        var cairoNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, cairoZone);
        var cairoStartOfDay = cairoNow.Date;
        var cairoEndOfDay = cairoStartOfDay.AddDays(1);

        var utcStart = TimeZoneInfo.ConvertTimeToUtc(cairoStartOfDay, cairoZone);
        var utcEnd = TimeZoneInfo.ConvertTimeToUtc(cairoEndOfDay, cairoZone);

        var canViewProfit = _currentUserService.Role is Roles.Admin or StoreRoles.TenantOwner or StoreRoles.StoreManager;

        // Invoices completed today (filtered by sales visibility scope)
        var invoicesQuery = _context.SalesInvoices
            .AsNoTracking()
            .Where(i => i.Status == SalesInvoiceStatus.Completed &&
                        i.InvoiceDate >= utcStart &&
                        i.InvoiceDate < utcEnd);

        invoicesQuery = await _salesVisibilityService.ApplySalesFilterAsync(invoicesQuery, cancellationToken);

        if (canViewProfit)
        {
            invoicesQuery = invoicesQuery.Include(i => i.Items);
        }

        var completedInvoices = await invoicesQuery.ToListAsync(cancellationToken);
        var invoiceIds = completedInvoices.Select(i => i.Id).ToList();

        // Payments collected today (including initial and subsequent payments)
        var paymentsQuery = _context.SalePayments
            .AsNoTracking()
            .Where(p => p.PaymentDateTimeUtc >= utcStart && p.PaymentDateTimeUtc < utcEnd);

        var effectiveScope = await _salesVisibilityService.GetEffectiveScopeAsync(cancellationToken);
        if (effectiveScope == SalesVisibilityScope.OwnSalesOnly)
        {
            paymentsQuery = paymentsQuery.Where(p => invoiceIds.Contains(p.SalesInvoiceId));
        }

        var todayPayments = await paymentsQuery.ToListAsync(cancellationToken);

        // Today's returns & refunds (deducted from net daily sales and net cash/wallet receipts)
        var todayReturnsQuery = _context.Returns
            .AsNoTracking()
            .Where(r => r.ReturnDateUtc >= utcStart && r.ReturnDateUtc < utcEnd);

        if (effectiveScope == SalesVisibilityScope.OwnSalesOnly)
        {
            var currentUserId = _currentUserService.UserId ?? 0;
            todayReturnsQuery = todayReturnsQuery.Where(r =>
                invoiceIds.Contains(r.SalesInvoiceId) || r.ProcessedByUserId == currentUserId);
        }

        var todayReturns = await todayReturnsQuery.ToListAsync(cancellationToken);
        var todayReturnsTotal = todayReturns.Sum(r => r.TotalRefundAmount);
        var cashRefundsTotal = todayReturns
            .Where(r => r.RefundPaymentMethod == PaymentMethod.Cash)
            .Sum(r => r.TotalRefundAmount);
        var walletRefundsTotal = todayReturns
            .Where(r => r.RefundPaymentMethod == PaymentMethod.ElectronicWallet)
            .Sum(r => r.TotalRefundAmount);

        var totalSales = Math.Max(0m, completedInvoices.Sum(i => i.TotalAmount) - todayReturnsTotal);
        var totalPaid = completedInvoices.Sum(i => i.PaidAmount);
        var totalRemaining = completedInvoices.Sum(i => i.RemainingAmount);
        var invoiceCount = completedInvoices.Count;

        var cashTotal = Math.Max(0m, todayPayments
            .Where(p => p.PaymentMethod == PaymentMethod.Cash)
            .Sum(p => p.Amount) - cashRefundsTotal);

        var walletTotal = Math.Max(0m, todayPayments
            .Where(p => p.PaymentMethod == PaymentMethod.ElectronicWallet)
            .Sum(p => p.Amount) - walletRefundsTotal);

        // Role-scoped profit calculation (DEC-07-03): Strictly reserved for Admin, TenantOwner, StoreManager
        decimal? totalCost = null;
        decimal? totalProfit = null;
        decimal? profitMarginPercentage = null;

        if (canViewProfit)
        {
            var returnItems = await _context.ReturnItems
                .AsNoTracking()
                .Include(ri => ri.Return)
                .Where(ri => invoiceIds.Contains(ri.Return!.SalesInvoiceId) && !ri.Return.IsDeleted)
                .ToListAsync(cancellationToken);

            var returnsByItem = returnItems
                .GroupBy(ri => ri.SalesInvoiceItemId)
                .ToDictionary(g => g.Key, g => g.Sum(x => x.QuantityReturned));

            decimal costSum = 0m;
            decimal revenueSum = 0m;

            foreach (var inv in completedInvoices)
            {
                foreach (var item in inv.Items)
                {
                    var returnedQty = returnsByItem.GetValueOrDefault(item.Id, 0);
                    var netQty = Math.Max(0, item.QuantitySold - returnedQty);
                    if (netQty > 0)
                    {
                        var lineRevenue = item.SellingPricePerUnit * netQty;
                        revenueSum += lineRevenue;
                        if (item.UnitPurchaseCost.HasValue)
                        {
                            costSum += item.UnitPurchaseCost.Value * netQty;
                        }
                    }
                }
            }

            totalCost = costSum;
            totalProfit = revenueSum - costSum;
            profitMarginPercentage = revenueSum > 0
                ? Math.Round((totalProfit.Value / revenueSum) * 100m, 2, MidpointRounding.AwayFromZero)
                : 0m;
        }

        return new DailySalesSummaryDto(
            cairoStartOfDay.ToString("yyyy-MM-dd"),
            totalSales,
            totalPaid,
            totalRemaining,
            invoiceCount,
            cashTotal,
            walletTotal,
            totalCost,
            totalProfit,
            profitMarginPercentage);
    }
}
