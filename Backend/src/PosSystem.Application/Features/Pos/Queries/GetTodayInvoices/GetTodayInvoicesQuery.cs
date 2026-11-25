using System.Globalization;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Pos.Queries.GetSimpleReceipt;
using PosSystem.Domain.Constants;

namespace PosSystem.Application.Features.Pos.Queries.GetTodayInvoices;

public record GetTodayInvoicesQuery : IRequest<IReadOnlyList<SalesInvoiceSummaryDto>>;

public class GetTodayInvoicesQueryHandler : IRequestHandler<GetTodayInvoicesQuery, IReadOnlyList<SalesInvoiceSummaryDto>>
{
    private readonly IApplicationDbContext _context;
    private readonly ISalesVisibilityService _salesVisibilityService;
    private readonly ITimeZoneService? _timeZoneService;

    public GetTodayInvoicesQueryHandler(
        IApplicationDbContext context,
        ISalesVisibilityService salesVisibilityService,
        ITimeZoneService? timeZoneService = null)
    {
        _context = context;
        _salesVisibilityService = salesVisibilityService;
        _timeZoneService = timeZoneService;
    }

    public async Task<IReadOnlyList<SalesInvoiceSummaryDto>> Handle(GetTodayInvoicesQuery request, CancellationToken cancellationToken)
    {
        var cairoZone = _timeZoneService?.GetCairoTimeZone() ?? GetSimpleReceiptQueryHandler.GetCairoTimeZone();
        var cairoNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, cairoZone);
        var cairoStartOfDay = cairoNow.Date;
        var cairoEndOfDay = cairoStartOfDay.AddDays(1);

        var utcStart = TimeZoneInfo.ConvertTimeToUtc(cairoStartOfDay, cairoZone);
        var utcEnd = TimeZoneInfo.ConvertTimeToUtc(cairoEndOfDay, cairoZone);

        var invoicesQuery = _context.SalesInvoices
            .AsNoTracking()
            .Include(i => i.CashierUser)
            .Include(i => i.Customer)
            .Where(i => i.Status == SalesInvoiceStatus.Completed &&
                        i.InvoiceDate >= utcStart &&
                        i.InvoiceDate < utcEnd);

        invoicesQuery = await _salesVisibilityService.ApplySalesFilterAsync(invoicesQuery, cancellationToken);

        var invoices = await invoicesQuery
            .OrderByDescending(i => i.InvoiceDate)
            .ToListAsync(cancellationToken);

        return invoices.Select(i =>
        {
            var cairoDt = TimeZoneInfo.ConvertTimeFromUtc(i.InvoiceDate, cairoZone);
            return new SalesInvoiceSummaryDto(
                i.Id,
                i.InvoiceNumber,
                i.InvoiceDate,
                cairoDt.ToString("yyyy-MM-dd hh:mm tt", CultureInfo.InvariantCulture),
                i.TotalAmount,
                i.PaidAmount,
                i.RemainingAmount,
                i.Status,
                i.PaymentStatus,
                i.CashierUser?.Username ?? "Unknown",
                i.Customer?.Name);
        }).ToList();
    }
}
