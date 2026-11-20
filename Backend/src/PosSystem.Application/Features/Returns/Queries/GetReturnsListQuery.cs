using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Returns.DTOs;

namespace PosSystem.Application.Features.Returns.Queries;

public record GetReturnsListQuery(
    string? Period = null,
    string? Date = null,
    string? StartDate = null,
    string? EndDate = null,
    int? Year = null,
    int? Month = null,
    string? SearchTerm = null,
    int Page = 1,
    int PageSize = 20) : IRequest<ReturnsListResponse>;

public class GetReturnsListQueryHandler : IRequestHandler<GetReturnsListQuery, ReturnsListResponse>
{
    private readonly IApplicationDbContext _context;
    private readonly ITimeZoneService _timeZoneService;

    public GetReturnsListQueryHandler(
        IApplicationDbContext context,
        ITimeZoneService timeZoneService)
    {
        _context = context;
        _timeZoneService = timeZoneService;
    }

    public async Task<ReturnsListResponse> Handle(GetReturnsListQuery request, CancellationToken cancellationToken)
    {
        var query = _context.Returns
            .AsNoTracking()
            .Include(r => r.SalesInvoice)
            .Include(r => r.ProcessedByUser)
            .Include(r => r.Items)
            .Where(r => !r.IsDeleted);

        if (!string.IsNullOrWhiteSpace(request.Period) ||
            !string.IsNullOrWhiteSpace(request.Date) ||
            !string.IsNullOrWhiteSpace(request.StartDate) ||
            request.Year.HasValue)
        {
            var (startUtc, endUtc) = _timeZoneService.GetCairoPeriodUtcRange(
                request.Period ?? "daily",
                request.Date,
                request.StartDate,
                request.EndDate,
                request.Year,
                request.Month);

            query = query.Where(r => r.ReturnDateUtc >= startUtc && r.ReturnDateUtc < endUtc);
        }

        if (!string.IsNullOrWhiteSpace(request.SearchTerm))
        {
            var term = request.SearchTerm.Trim();
            query = query.Where(r =>
                r.ReturnNumber.Contains(term) ||
                r.SalesInvoice!.InvoiceNumber.Contains(term) ||
                (r.Reason != null && r.Reason.Contains(term)));
        }

        var totalCount = await query.CountAsync(cancellationToken);
        var page = request.Page > 0 ? request.Page : 1;
        var pageSize = request.PageSize > 0 ? Math.Min(request.PageSize, 100) : 20;

        var returns = await query
            .OrderByDescending(r => r.ReturnDateUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(r => new ReturnSummaryDto(
                r.Id,
                r.ReturnNumber,
                r.SalesInvoiceId,
                r.SalesInvoice!.InvoiceNumber,
                r.ReturnDateUtc,
                r.TotalRefundAmount,
                r.RefundPaymentMethod,
                r.Reason,
                r.ProcessedByUser != null ? r.ProcessedByUser.Username : "System",
                r.Items.Count))
            .ToListAsync(cancellationToken);

        var totalPages = (int)Math.Ceiling((double)totalCount / pageSize);

        return new ReturnsListResponse(
            returns,
            totalCount,
            page,
            pageSize,
            totalPages);
    }
}
