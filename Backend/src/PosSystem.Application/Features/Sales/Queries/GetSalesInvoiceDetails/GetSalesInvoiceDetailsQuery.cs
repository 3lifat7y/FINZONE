using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Sales.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Sales.Queries.GetSalesInvoiceDetails;

public record GetSalesInvoiceDetailsQuery(int Id) : IRequest<SalesInvoiceDetailsDto>;

public class GetSalesInvoiceDetailsQueryHandler : IRequestHandler<GetSalesInvoiceDetailsQuery, SalesInvoiceDetailsDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ITimeZoneService _timeZoneService;
    private readonly ISalesVisibilityService _salesVisibilityService;

    public GetSalesInvoiceDetailsQueryHandler(
        IApplicationDbContext context,
        ITimeZoneService timeZoneService,
        ISalesVisibilityService salesVisibilityService)
    {
        _context = context;
        _timeZoneService = timeZoneService;
        _salesVisibilityService = salesVisibilityService;
    }

    public async Task<SalesInvoiceDetailsDto> Handle(GetSalesInvoiceDetailsQuery request, CancellationToken cancellationToken)
    {
        var invoice = await _context.SalesInvoices
            .AsNoTracking()
            .Include(i => i.Items)
            .Include(i => i.Customer)
            .Include(i => i.CashierUser)
            .Include(i => i.CreatedByUser)
            .Include(i => i.CompletedByUser)
            .FirstOrDefaultAsync(i => i.Id == request.Id, cancellationToken);

        if (invoice == null)
        {
            throw new EntityNotFoundException(nameof(SalesInvoice), request.Id);
        }

        // Server-enforced sales visibility authorization check
        var canAccess = await _salesVisibilityService.CanAccessInvoiceAsync(invoice, cancellationToken);
        if (!canAccess)
        {
            throw new EntityNotFoundException(nameof(SalesInvoice), request.Id);
        }

        var returnItems = await _context.ReturnItems
            .AsNoTracking()
            .Where(ri => ri.Return!.SalesInvoiceId == request.Id && !ri.Return.IsDeleted)
            .ToListAsync(cancellationToken);

        var returnsByItem = returnItems
            .GroupBy(ri => ri.SalesInvoiceItemId)
            .ToDictionary(g => g.Key, g => g.Sum(x => x.QuantityReturned));

        var invoiceHasUndeterminedCost = false;
        decimal totalProfitSum = 0m;

        // Frozen product snapshot verification (Historical Immutability)
        var itemDtos = invoice.Items.Select(i =>
        {
            var returnedQty = returnsByItem.GetValueOrDefault(i.Id, 0m);
            var netQty = Math.Max(0m, i.QuantitySold - returnedQty);
            decimal? lineProfit = null;

            if (i.UnitPurchaseCost.HasValue)
            {
                lineProfit = (i.SellingPricePerUnit - i.UnitPurchaseCost.Value) * netQty;
                totalProfitSum += lineProfit.Value;
            }
            else
            {
                invoiceHasUndeterminedCost = true;
            }

            return new SalesInvoiceItemDetailDto(
                i.ProductId,
                i.ProductNameSnapshot,
                i.QuantitySold,
                i.SellingPricePerUnit,
                i.LineTotal,
                i.UnitPurchaseCost,
                lineProfit,
                returnedQty,
                netQty,
                i.AttributesJson);
        }).ToList();

        var cashierName = invoice.CashierUser?.FullName
            ?? (!string.IsNullOrWhiteSpace(invoice.CashierUser?.Username) ? invoice.CashierUser.Username : null);

        if (cashierName == null && invoice.CashierUserId > 0)
        {
            var cashier = await _context.AppUsers.IgnoreQueryFilters()
                .FirstOrDefaultAsync(u => u.Id == invoice.CashierUserId, cancellationToken);
            cashierName = cashier?.FullName ?? cashier?.Username ?? "غير معروف";
        }
        else
        {
            cashierName ??= "غير معروف";
        }

        string recordedByUserName;
        if (invoice.CreatedByUser != null && !string.IsNullOrWhiteSpace(invoice.CreatedByUser.FullName))
        {
            recordedByUserName = invoice.CreatedByUser.FullName;
        }
        else if (invoice.CreatedByUserId.HasValue)
        {
            var creator = await _context.AppUsers.IgnoreQueryFilters()
                .FirstOrDefaultAsync(u => u.Id == invoice.CreatedByUserId.Value, cancellationToken);
            recordedByUserName = creator?.FullName ?? (!string.IsNullOrWhiteSpace(creator?.Username) ? creator.Username : "غير معروف");
        }
        else
        {
            // Historical invoice with no reliable creator
            recordedByUserName = "غير معروف";
        }

        string? completedByName = null;
        if (invoice.CompletedByUser != null && !string.IsNullOrWhiteSpace(invoice.CompletedByUser.FullName))
        {
            completedByName = invoice.CompletedByUser.FullName;
        }
        else if (invoice.CompletedByUserId.HasValue)
        {
            var completedUser = await _context.AppUsers.IgnoreQueryFilters()
                .FirstOrDefaultAsync(u => u.Id == invoice.CompletedByUserId.Value, cancellationToken);
            completedByName = completedUser?.FullName ?? completedUser?.Username;
        }

        string? modifiedByName = null;
        if (invoice.LastModifiedByUserId.HasValue)
        {
            var modifier = await _context.AppUsers.IgnoreQueryFilters()
                .FirstOrDefaultAsync(u => u.Id == invoice.LastModifiedByUserId.Value, cancellationToken);
            modifiedByName = modifier?.FullName ?? modifier?.Username;
        }

        return new SalesInvoiceDetailsDto(
            invoice.Id,
            invoice.InvoiceNumber,
            _timeZoneService.FormatCairoLocal(invoice.InvoiceDate),
            invoice.TotalAmount,
            invoice.PaidAmount,
            invoice.RemainingAmount,
            invoice.Status,
            invoice.PaymentStatus,
            invoice.Customer?.Name,
            itemDtos,
            cashierName,
            invoice.CashierUser?.PhoneNumber,
            invoice.CreatedByUserId,
            recordedByUserName,
            invoice.CompletedByUserId,
            completedByName,
            invoice.LastModifiedByUserId,
            modifiedByName,
            invoiceHasUndeterminedCost ? null : totalProfitSum,
            invoiceHasUndeterminedCost,
            invoice.OrderType,
            invoice.Notes);
    }
}
