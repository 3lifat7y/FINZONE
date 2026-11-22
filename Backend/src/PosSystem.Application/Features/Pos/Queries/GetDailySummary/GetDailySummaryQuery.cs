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

    public GetDailySummaryQueryHandler(
        IApplicationDbContext context,
        ISalesVisibilityService salesVisibilityService)
    {
        _context = context;
        _salesVisibilityService = salesVisibilityService;
    }

    public async Task<DailySalesSummaryDto> Handle(GetDailySummaryQuery request, CancellationToken cancellationToken)
    {
        var cairoZone = GetSimpleReceiptQueryHandler.GetCairoTimeZone();
        var cairoNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, cairoZone);
        var cairoStartOfDay = cairoNow.Date;
        var cairoEndOfDay = cairoStartOfDay.AddDays(1);

        var utcStart = TimeZoneInfo.ConvertTimeToUtc(cairoStartOfDay, cairoZone);
        var utcEnd = TimeZoneInfo.ConvertTimeToUtc(cairoEndOfDay, cairoZone);

        // Invoices completed today (filtered by sales visibility scope)
        var invoicesQuery = _context.SalesInvoices
            .AsNoTracking()
            .Where(i => i.Status == SalesInvoiceStatus.Completed &&
                        i.InvoiceDate >= utcStart &&
                        i.InvoiceDate < utcEnd);

        invoicesQuery = await _salesVisibilityService.ApplySalesFilterAsync(invoicesQuery, cancellationToken);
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

        var totalSales = completedInvoices.Sum(i => i.TotalAmount);
        var totalPaid = completedInvoices.Sum(i => i.PaidAmount);
        var totalRemaining = completedInvoices.Sum(i => i.RemainingAmount);
        var invoiceCount = completedInvoices.Count;

        var cashTotal = todayPayments
            .Where(p => p.PaymentMethod == PaymentMethod.Cash)
            .Sum(p => p.Amount);

        var walletTotal = todayPayments
            .Where(p => p.PaymentMethod == PaymentMethod.ElectronicWallet)
            .Sum(p => p.Amount);

        return new DailySalesSummaryDto(
            cairoStartOfDay.ToString("yyyy-MM-dd"),
            totalSales,
            totalPaid,
            totalRemaining,
            invoiceCount,
            cashTotal,
            walletTotal);
    }
}
