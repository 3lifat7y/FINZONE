using System.Globalization;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.Queries.GetSimpleReceipt;
using PosSystem.Application.Features.Returns.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Returns.Queries;

public record GetReturnReceiptQuery(int ReturnId) : IRequest<ReturnReceiptDto>;

public class GetReturnReceiptQueryHandler : IRequestHandler<GetReturnReceiptQuery, ReturnReceiptDto>
{
    private const string ReceiptTitle = "إيصال مرتجع مبيعات";

    private readonly IApplicationDbContext _context;
    private readonly ITenantContext? _tenantContext;
    private readonly ITimeZoneService? _timeZoneService;

    public GetReturnReceiptQueryHandler(
        IApplicationDbContext context,
        ITenantContext? tenantContext = null,
        ITimeZoneService? timeZoneService = null)
    {
        _context = context;
        _tenantContext = tenantContext;
        _timeZoneService = timeZoneService;
    }

    public async Task<ReturnReceiptDto> Handle(GetReturnReceiptQuery request, CancellationToken cancellationToken)
    {
        var returnEntity = await _context.Returns
            .AsNoTracking()
            .Include(r => r.SalesInvoice)
            .Include(r => r.ProcessedByUser)
            .Include(r => r.Items)
            .FirstOrDefaultAsync(r => r.Id == request.ReturnId && !r.IsDeleted, cancellationToken);

        if (returnEntity == null)
        {
            throw new EntityNotFoundException(nameof(Return), request.ReturnId);
        }

        var targetTenantId = returnEntity.TenantId != Guid.Empty ? returnEntity.TenantId : (_tenantContext?.TenantId ?? Guid.Empty);
        string storeName = "MONO";
        string storeSubtitle = "نظام نقاط البيع وإدارة الأعمال";
        if (targetTenantId != Guid.Empty)
        {
            var tenant = await _context.Tenants
                .AsNoTracking()
                .IgnoreQueryFilters()
                .FirstOrDefaultAsync(t => t.Id == targetTenantId, cancellationToken);
            if (!string.IsNullOrWhiteSpace(tenant?.Name))
            {
                storeName = tenant.Name;
            }
        }

        var cairoZone = _timeZoneService?.GetCairoTimeZone() ?? GetSimpleReceiptQueryHandler.GetCairoTimeZone();
        var cairoDateTime = TimeZoneInfo.ConvertTimeFromUtc(returnEntity.ReturnDateUtc, cairoZone);
        var dateTimeLocal = cairoDateTime.ToString("yyyy-MM-dd hh:mm tt", CultureInfo.InvariantCulture);

        var receiptItems = returnEntity.Items.Select(i => new ReturnReceiptItemDto(
            i.ProductNameSnapshot,
            i.QuantityReturned,
            i.UnitRefundPrice,
            i.LineTotalRefund)).ToList();

        var cashierName = returnEntity.ProcessedByUser != null ? returnEntity.ProcessedByUser.Username : "كاشير";
        var remainingBalance = returnEntity.SalesInvoice?.RemainingAmount ?? 0m;

        return new ReturnReceiptDto(
            storeName,
            storeSubtitle,
            ReceiptTitle,
            returnEntity.ReturnNumber,
            returnEntity.SalesInvoice?.InvoiceNumber ?? string.Empty,
            dateTimeLocal,
            cashierName,
            returnEntity.RefundPaymentMethod,
            returnEntity.Reason,
            receiptItems,
            returnEntity.TotalRefundAmount,
            remainingBalance);
    }
}
