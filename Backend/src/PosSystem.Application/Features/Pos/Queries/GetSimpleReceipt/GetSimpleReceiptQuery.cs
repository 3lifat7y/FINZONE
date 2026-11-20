using System.Globalization;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Pos.Queries.GetSimpleReceipt;

public record GetSimpleReceiptQuery(int InvoiceId) : IRequest<SimpleSalesReceiptDto>;

public class GetSimpleReceiptQueryHandler : IRequestHandler<GetSimpleReceiptQuery, SimpleSalesReceiptDto>
{
    private const string StoreName = "يونس للعطور ومستحضرات التجميل";
    private readonly IApplicationDbContext _context;

    public GetSimpleReceiptQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<SimpleSalesReceiptDto> Handle(GetSimpleReceiptQuery request, CancellationToken cancellationToken)
    {
        var invoice = await _context.SalesInvoices
            .AsNoTracking()
            .Include(i => i.Items)
            .FirstOrDefaultAsync(i => i.Id == request.InvoiceId, cancellationToken);

        if (invoice == null)
        {
            throw new EntityNotFoundException(nameof(SalesInvoice), request.InvoiceId);
        }

        if (invoice.Status != SalesInvoiceStatus.Completed)
        {
            throw new BusinessRuleValidationException("RECEIPT_FOR_COMPLETED_ONLY", "Receipt can only be generated for completed sales invoices.");
        }

        // Convert UTC timestamp to Cairo local time (Africa/Cairo / Egypt Standard Time)
        var cairoZone = GetCairoTimeZone();
        var utcTimestamp = invoice.CompletedAtUtc ?? invoice.InvoiceDate;
        var cairoDateTime = TimeZoneInfo.ConvertTimeFromUtc(utcTimestamp, cairoZone);
        var dateTimeLocal = cairoDateTime.ToString("yyyy-MM-dd hh:mm tt", CultureInfo.InvariantCulture);

        // Map strictly the 9 approved items (Decision 07)
        var receiptItems = invoice.Items
            .Select(i => new ReceiptItemDto(
                i.ProductNameSnapshot,
                i.QuantitySold,
                i.SellingPricePerUnit))
            .ToList();

        return new SimpleSalesReceiptDto(
            StoreName,
            invoice.InvoiceNumber,
            dateTimeLocal,
            receiptItems,
            invoice.TotalAmount,
            invoice.PaidAmount,
            invoice.RemainingAmount);
    }

    public static TimeZoneInfo GetCairoTimeZone()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Egypt Standard Time");
        }
        catch (TimeZoneNotFoundException)
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Africa/Cairo");
        }
    }
}
