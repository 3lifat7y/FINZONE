using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Returns.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Returns.Queries;

public record GetReturnDetailsQuery(int Id) : IRequest<ReturnDetailsDto>;

public class GetReturnDetailsQueryHandler : IRequestHandler<GetReturnDetailsQuery, ReturnDetailsDto>
{
    private readonly IApplicationDbContext _context;

    public GetReturnDetailsQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<ReturnDetailsDto> Handle(GetReturnDetailsQuery request, CancellationToken cancellationToken)
    {
        var returnEntity = await _context.Returns
            .AsNoTracking()
            .Include(r => r.SalesInvoice)
            .Include(r => r.ProcessedByUser)
            .Include(r => r.Items)
            .FirstOrDefaultAsync(r => r.Id == request.Id && !r.IsDeleted, cancellationToken);

        if (returnEntity == null)
        {
            throw new EntityNotFoundException(nameof(Return), request.Id);
        }

        var items = returnEntity.Items.Select(item => new ReturnItemDetailsDto(
            item.Id,
            item.SalesInvoiceItemId,
            item.ProductId,
            item.ProductNameSnapshot,
            item.QuantityReturned,
            item.UnitRefundPrice,
            item.LineTotalRefund,
            item.ProductVariantId,
            item.SerialNumber,
            item.Disposition,
            item.RestockToInventory)).ToList();

        return new ReturnDetailsDto(
            returnEntity.Id,
            returnEntity.ReturnNumber,
            returnEntity.SalesInvoiceId,
            returnEntity.SalesInvoice?.InvoiceNumber ?? string.Empty,
            returnEntity.ReturnDateUtc,
            returnEntity.TotalRefundAmount,
            returnEntity.RefundPaymentMethod,
            returnEntity.Reason,
            returnEntity.ProcessedByUserId,
            returnEntity.ProcessedByUser != null ? returnEntity.ProcessedByUser.Username : "System",
            items);
    }
}
