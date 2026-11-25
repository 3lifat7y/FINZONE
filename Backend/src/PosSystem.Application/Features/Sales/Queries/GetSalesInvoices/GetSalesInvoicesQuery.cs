using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Sales.DTOs;
using PosSystem.Domain.Constants;

namespace PosSystem.Application.Features.Sales.Queries.GetSalesInvoices;

public record GetSalesInvoicesQuery(
    string? Period = "daily",
    string? Date = null,
    string? StartDate = null,
    string? EndDate = null,
    int? Year = null,
    int? Month = null,
    string? InvoiceNumber = null,
    int Page = 1,
    int PageSize = 20) : IRequest<SalesInvoicesListResponse>;

public class GetSalesInvoicesQueryHandler : IRequestHandler<GetSalesInvoicesQuery, SalesInvoicesListResponse>
{
    private readonly IApplicationDbContext _context;
    private readonly ITimeZoneService _timeZoneService;
    private readonly ISalesVisibilityService _salesVisibilityService;

    public GetSalesInvoicesQueryHandler(
        IApplicationDbContext context,
        ITimeZoneService timeZoneService,
        ISalesVisibilityService salesVisibilityService)
    {
        _context = context;
        _timeZoneService = timeZoneService;
        _salesVisibilityService = salesVisibilityService;
    }

    public async Task<SalesInvoicesListResponse> Handle(GetSalesInvoicesQuery request, CancellationToken cancellationToken)
    {
        var (startUtc, endUtc) = _timeZoneService.GetCairoPeriodUtcRange(
            request.Period,
            request.Date,
            request.StartDate,
            request.EndDate,
            request.Year,
            request.Month);

        // Strict Invariant: Historical sales review includes ONLY completed sales invoices (Decision 04)
        var query = _context.SalesInvoices
            .AsNoTracking()
            .Where(i => i.Status == SalesInvoiceStatus.Completed &&
                        !i.IsDeleted &&
                        i.InvoiceDate >= startUtc &&
                        i.InvoiceDate < endUtc);

        if (!string.IsNullOrWhiteSpace(request.InvoiceNumber))
        {
            var invoiceSearch = request.InvoiceNumber.Trim();
            query = query.Where(i => EF.Functions.Like(i.InvoiceNumber, $"%{invoiceSearch}%"));
        }

        // Apply server-enforced sales visibility authorization filter (AllSales vs OwnSalesOnly)
        query = await _salesVisibilityService.ApplySalesFilterAsync(query, cancellationToken);

        var totalCount = await query.CountAsync(cancellationToken);
        var periodTotalAmount = totalCount > 0 ? await query.SumAsync(i => i.TotalAmount, cancellationToken) : 0m;

        decimal periodTotalProfit = 0m;
        int invoicesWithMissingCostCount = 0;
        bool hasAnyUndeterminedCost = false;

        if (totalCount > 0)
        {
            var matchingInvoiceIdsQuery = query.Select(i => i.Id);

            var missingCostInvoiceIds = await _context.SalesInvoiceItems
                .Where(item => matchingInvoiceIdsQuery.Contains(item.SalesInvoiceId) && item.UnitPurchaseCost == null)
                .Select(item => item.SalesInvoiceId)
                .Distinct()
                .ToListAsync(cancellationToken);

            invoicesWithMissingCostCount = missingCostInvoiceIds.Count;
            hasAnyUndeterminedCost = invoicesWithMissingCostCount > 0;

            var salesProfit = await _context.SalesInvoiceItems
                .Where(item => matchingInvoiceIdsQuery.Contains(item.SalesInvoiceId) && !missingCostInvoiceIds.Contains(item.SalesInvoiceId))
                .SumAsync(item => (decimal?)((item.SellingPricePerUnit - item.UnitPurchaseCost!.Value) * item.QuantitySold), cancellationToken) ?? 0m;

            var returnProfitReduction = await _context.ReturnItems
                .Where(ri => matchingInvoiceIdsQuery.Contains(ri.Return!.SalesInvoiceId) && !ri.Return.IsDeleted && !missingCostInvoiceIds.Contains(ri.Return.SalesInvoiceId))
                .SumAsync(ri => (decimal?)((ri.SalesInvoiceItem!.SellingPricePerUnit - ri.SalesInvoiceItem.UnitPurchaseCost!.Value) * ri.QuantityReturned), cancellationToken) ?? 0m;

            periodTotalProfit = salesProfit - returnProfitReduction;
        }

        var page = request.Page > 0 ? request.Page : 1;
        var pageSize = request.PageSize > 0 ? Math.Min(request.PageSize, 100) : 20;

        var items = await query
            .Include(i => i.Customer)
            .Include(i => i.CreatedByUser)
            .Include(i => i.Items)
            .OrderByDescending(i => i.InvoiceDate)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        var pageInvoiceIds = items.Select(i => i.Id).ToList();

        var pageReturnItems = await _context.ReturnItems
            .AsNoTracking()
            .Include(ri => ri.Return)
            .Where(ri => pageInvoiceIds.Contains(ri.Return!.SalesInvoiceId) && !ri.Return.IsDeleted)
            .ToListAsync(cancellationToken);

        var returnsByItem = pageReturnItems
            .GroupBy(ri => ri.SalesInvoiceItemId)
            .ToDictionary(g => g.Key, g => g.Sum(x => x.QuantityReturned));

        var dtoList = items.Select(i =>
        {
            var invoiceHasUndeterminedCost = false;
            decimal invoiceProfit = 0m;

            foreach (var item in i.Items)
            {
                if (!item.UnitPurchaseCost.HasValue)
                {
                    invoiceHasUndeterminedCost = true;
                }
                else
                {
                    var returnedQty = returnsByItem.GetValueOrDefault(item.Id, 0m);
                    var netQty = Math.Max(0m, item.QuantitySold - returnedQty);
                    invoiceProfit += (item.SellingPricePerUnit - item.UnitPurchaseCost.Value) * netQty;
                }
            }

            return new HistoricalSalesInvoiceDto(
                i.Id,
                i.InvoiceNumber,
                _timeZoneService.FormatCairoLocal(i.InvoiceDate),
                i.TotalAmount,
                i.PaidAmount,
                i.RemainingAmount,
                i.PaymentStatus,
                i.Customer?.Name,
                i.CreatedByUser != null ? i.CreatedByUser.FullName : (i.CreatedByUserId.HasValue ? "مستخدم محذوف" : "غير معروف"),
                invoiceHasUndeterminedCost ? null : invoiceProfit,
                invoiceHasUndeterminedCost);
        }).ToList();

        return new SalesInvoicesListResponse(
            totalCount,
            periodTotalAmount,
            dtoList,
            periodTotalProfit,
            invoicesWithMissingCostCount,
            hasAnyUndeterminedCost);
    }
}
