using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Inventory.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Industry.Tracking;

public record GetExpiryAlertsQuery(int WithinDays = 90, bool IncludeExpired = true) : IRequest<IReadOnlyList<InventoryBatchDto>>;

public class GetExpiryAlertsQueryHandler : IRequestHandler<GetExpiryAlertsQuery, IReadOnlyList<InventoryBatchDto>>
{
    private readonly IApplicationDbContext _context;
    private readonly ITimeZoneService? _timeZoneService;

    public GetExpiryAlertsQueryHandler(IApplicationDbContext context, ITimeZoneService? timeZoneService = null)
    {
        _context = context;
        _timeZoneService = timeZoneService;
    }

    public async Task<IReadOnlyList<InventoryBatchDto>> Handle(GetExpiryAlertsQuery request, CancellationToken cancellationToken)
    {
        var today = _timeZoneService != null
            ? _timeZoneService.ConvertToCairoLocal(DateTime.UtcNow).Date
            : DateTime.UtcNow.Date;
        var horizon = request.WithinDays <= 0 ? DateTime.MaxValue : today.AddDays(request.WithinDays);

        var batches = await _context.InventoryBatches
            .AsNoTracking()
            .Include(b => b.Product)
            .Where(b => b.RemainingQuantity > 0 && b.Product != null && !b.Product.IsDeleted)
            .Where(b => b.ExpiryDate.HasValue && b.ExpiryDate.Value.Date <= horizon)
            .OrderBy(b => b.ExpiryDate)
            .ToListAsync(cancellationToken);

        return batches
            .Where(b => request.IncludeExpired || (b.ExpiryDate.HasValue && b.ExpiryDate.Value.Date > today))
            .Select(b =>
            {
                var days = b.ExpiryDate.HasValue ? (int?)(b.ExpiryDate.Value.Date - today).TotalDays : null;
                var expired = b.ExpiryDate.HasValue && b.ExpiryDate.Value.Date <= today;
                return new InventoryBatchDto(
                    b.Id,
                    b.ProductId,
                    b.Product?.Name ?? string.Empty,
                    b.BatchNumber,
                    b.ExpiryDate,
                    b.InitialQuantity,
                    b.RemainingQuantity,
                    b.PurchaseInvoiceId,
                    b.ReceivedAtUtc,
                    days,
                    expired);
            })
            .ToList();
    }
}

public record GetSerialUnitsQuery(string? Search = null, string? Status = null) : IRequest<IReadOnlyList<InventorySerialUnitDto>>;

public class GetSerialUnitsQueryHandler : IRequestHandler<GetSerialUnitsQuery, IReadOnlyList<InventorySerialUnitDto>>
{
    private readonly IApplicationDbContext _context;

    public GetSerialUnitsQueryHandler(IApplicationDbContext context) => _context = context;

    public async Task<IReadOnlyList<InventorySerialUnitDto>> Handle(GetSerialUnitsQuery request, CancellationToken cancellationToken)
    {
        var query = _context.InventorySerialUnits
            .AsNoTracking()
            .Include(s => s.Product)
            .Include(s => s.Customer)
            .Where(s => s.Product != null && !s.Product.IsDeleted);

        if (!string.IsNullOrWhiteSpace(request.Status))
        {
            var st = request.Status.Trim();
            query = query.Where(s => s.Status == st);
        }

        if (!string.IsNullOrWhiteSpace(request.Search))
        {
            var term = request.Search.Trim().ToUpperInvariant();
            query = query.Where(s =>
                s.SerialNumber.ToUpper().Contains(term) ||
                (s.Imei != null && s.Imei.ToUpper().Contains(term)) ||
                s.Product!.Name.ToUpper().Contains(term));
        }

        return await query
            .OrderByDescending(s => s.CreatedAtUtc)
            .Take(200)
            .Select(s => new InventorySerialUnitDto(
                s.Id,
                s.ProductId,
                s.Product!.Name,
                s.SerialNumber,
                s.Imei,
                s.Status,
                s.PurchaseInvoiceId,
                s.SalesInvoiceId,
                s.CustomerId,
                s.Customer != null ? s.Customer.Name : null,
                s.WarrantyStartUtc,
                s.WarrantyExpiryUtc,
                s.Notes))
            .ToListAsync(cancellationToken);
    }
}

public record WarrantyLookupResultDto(
    int SerialUnitId,
    int ProductId,
    string ProductName,
    string SerialNumber,
    string? Imei,
    string Status,
    int? SalesInvoiceId,
    string? SalesInvoiceNumber,
    int? CustomerId,
    string? CustomerName,
    string? CustomerPhone,
    DateTime? WarrantyStartUtc,
    DateTime? WarrantyExpiryUtc,
    bool IsWarrantyActive,
    int DaysRemaining,
    string? Notes);

public record LookupWarrantyBySerialQuery(string SerialOrImei) : IRequest<WarrantyLookupResultDto>;

public class LookupWarrantyBySerialQueryHandler : IRequestHandler<LookupWarrantyBySerialQuery, WarrantyLookupResultDto>
{
    private readonly IApplicationDbContext _context;

    public LookupWarrantyBySerialQueryHandler(IApplicationDbContext context) => _context = context;

    public async Task<WarrantyLookupResultDto> Handle(LookupWarrantyBySerialQuery request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.SerialOrImei))
            throw new BusinessRuleValidationException("SERIAL_REQUIRED", "رقم السيريال أو IMEI مطلوب للاستعلام.");

        var normalized = request.SerialOrImei.Trim().ToUpperInvariant();
        var unit = await _context.InventorySerialUnits
            .AsNoTracking()
            .Include(s => s.Product)
            .Include(s => s.SalesInvoice)
            .Include(s => s.Customer)
            .FirstOrDefaultAsync(s => s.SerialNumber == normalized || s.Imei == normalized, cancellationToken);

        if (unit == null)
            throw new EntityNotFoundException(nameof(InventorySerialUnit), normalized);

        var now = DateTime.UtcNow;
        var daysRemaining = unit.WarrantyExpiryUtc.HasValue
            ? Math.Max(0, (int)Math.Ceiling((unit.WarrantyExpiryUtc.Value - now).TotalDays))
            : 0;
        var active = unit.WarrantyExpiryUtc.HasValue && unit.WarrantyExpiryUtc.Value > now;

        return new WarrantyLookupResultDto(
            unit.Id,
            unit.ProductId,
            unit.Product?.Name ?? string.Empty,
            unit.SerialNumber,
            unit.Imei,
            unit.Status,
            unit.SalesInvoiceId,
            unit.SalesInvoice?.InvoiceNumber,
            unit.CustomerId,
            unit.Customer?.Name,
            unit.Customer?.PhoneNumber,
            unit.WarrantyStartUtc,
            unit.WarrantyExpiryUtc,
            active,
            daysRemaining,
            unit.Notes);
    }
}
