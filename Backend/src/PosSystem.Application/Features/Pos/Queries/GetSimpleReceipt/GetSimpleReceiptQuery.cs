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
    private readonly IApplicationDbContext _context;
    private readonly ITenantContext? _tenantContext;
    private readonly ISalesVisibilityService? _salesVisibilityService;
    private readonly ITimeZoneService? _timeZoneService;

    public GetSimpleReceiptQueryHandler(
        IApplicationDbContext context,
        ITenantContext? tenantContext = null,
        ISalesVisibilityService? salesVisibilityService = null,
        ITimeZoneService? timeZoneService = null)
    {
        _context = context;
        _tenantContext = tenantContext;
        _salesVisibilityService = salesVisibilityService;
        _timeZoneService = timeZoneService;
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

        if (_salesVisibilityService != null)
        {
            var canAccess = await _salesVisibilityService.CanAccessInvoiceAsync(invoice, cancellationToken);
            if (!canAccess)
            {
                throw new EntityNotFoundException(nameof(SalesInvoice), request.InvoiceId);
            }
        }

        if (invoice.Status != SalesInvoiceStatus.Completed)
        {
            throw new BusinessRuleValidationException("RECEIPT_FOR_COMPLETED_ONLY", "Receipt can only be generated for completed sales invoices.");
        }

        var targetTenantId = invoice.TenantId != Guid.Empty ? invoice.TenantId : (_tenantContext?.TenantId ?? Guid.Empty);
        string storeName = "نقطة البيع";
        if (targetTenantId != Guid.Empty)
        {
            var tenant = await _context.Tenants
                .AsNoTracking()
                .IgnoreQueryFilters()
                .FirstOrDefaultAsync(t => t.Id == targetTenantId, cancellationToken);
            if (!string.IsNullOrWhiteSpace(tenant?.Name))
            {
                storeName = tenant.Name.Trim();
            }
        }

        // Convert UTC timestamp to tenant local time
        var cairoZone = _timeZoneService?.GetCairoTimeZone() ?? GetCairoTimeZone();
        var utcTimestamp = invoice.CompletedAtUtc ?? invoice.InvoiceDate;
        var cairoDateTime = TimeZoneInfo.ConvertTimeFromUtc(utcTimestamp, cairoZone);
        var dateTimeLocal = cairoDateTime.ToString("yyyy-MM-dd hh:mm tt", CultureInfo.InvariantCulture);

        // Map strictly the 9 approved items (Decision 07)
        var receiptItems = invoice.Items
            .Select(i => new ReceiptItemDto(
                i.ProductNameSnapshot,
                i.QuantitySold,
                i.SellingPricePerUnit,
                i.AttributesJson))
            .ToList();

        return new SimpleSalesReceiptDto(
            storeName,
            invoice.InvoiceNumber,
            dateTimeLocal,
            receiptItems,
            invoice.TotalAmount,
            invoice.PaidAmount,
            invoice.RemainingAmount,
            invoice.OrderType,
            invoice.Notes);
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
