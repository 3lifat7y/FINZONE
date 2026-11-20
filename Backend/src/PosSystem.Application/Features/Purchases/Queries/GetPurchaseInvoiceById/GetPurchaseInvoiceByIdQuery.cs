using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Purchases.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Purchases.Queries.GetPurchaseInvoiceById;

public record GetPurchaseInvoiceByIdQuery(int Id) : IRequest<PurchaseInvoiceDto>;

public class GetPurchaseInvoiceByIdQueryHandler : IRequestHandler<GetPurchaseInvoiceByIdQuery, PurchaseInvoiceDto>
{
    private readonly IApplicationDbContext _context;

    public GetPurchaseInvoiceByIdQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<PurchaseInvoiceDto> Handle(GetPurchaseInvoiceByIdQuery request, CancellationToken cancellationToken)
    {
        var invoice = await _context.PurchaseInvoices
            .AsNoTracking()
            .Include(p => p.Supplier)
            .Include(p => p.Items)
                .ThenInclude(i => i.Product)
                    .ThenInclude(pr => pr!.Barcode)
            .Include(p => p.CreatedByUser)
            .Include(p => p.ReceivedByUser)
            .Include(p => p.CancelledByUser)
            .FirstOrDefaultAsync(p => p.Id == request.Id, cancellationToken);

        if (invoice == null)
        {
            throw new EntityNotFoundException(nameof(PurchaseInvoice), request.Id);
        }

        var recordedByName = invoice.CreatedByUser?.FullName
            ?? (!string.IsNullOrWhiteSpace(invoice.CreatedByUser?.Username) ? invoice.CreatedByUser.Username : null);

        if (recordedByName == null && invoice.CreatedByUserId.HasValue)
        {
            var creator = await _context.AppUsers.IgnoreQueryFilters()
                .FirstOrDefaultAsync(u => u.Id == invoice.CreatedByUserId.Value, cancellationToken);
            recordedByName = creator?.FullName ?? creator?.Username;
        }

        var receivedByName = invoice.ReceivedByUser?.FullName
            ?? (!string.IsNullOrWhiteSpace(invoice.ReceivedByUser?.Username) ? invoice.ReceivedByUser.Username : null);

        if (receivedByName == null && invoice.ReceivedByUserId.HasValue)
        {
            var receiver = await _context.AppUsers.IgnoreQueryFilters()
                .FirstOrDefaultAsync(u => u.Id == invoice.ReceivedByUserId.Value, cancellationToken);
            receivedByName = receiver?.FullName ?? receiver?.Username;
        }

        var cancelledByName = invoice.CancelledByUser?.FullName
            ?? (!string.IsNullOrWhiteSpace(invoice.CancelledByUser?.Username) ? invoice.CancelledByUser.Username : null);

        if (cancelledByName == null && invoice.CancelledByUserId.HasValue)
        {
            var canceller = await _context.AppUsers.IgnoreQueryFilters()
                .FirstOrDefaultAsync(u => u.Id == invoice.CancelledByUserId.Value, cancellationToken);
            cancelledByName = canceller?.FullName ?? canceller?.Username;
        }

        return new PurchaseInvoiceDto(
            invoice.Id,
            invoice.InvoiceNumber,
            invoice.SupplierId,
            invoice.Supplier?.Name ?? string.Empty,
            invoice.InvoiceDate,
            invoice.TotalAmount,
            invoice.Status,
            invoice.ReceivedAtUtc,
            invoice.CancelledAtUtc,
            invoice.CancelledByUserId,
            invoice.CancellationReason,
            invoice.CreatedAtUtc,
            invoice.Items.Select(i => new PurchaseInvoiceItemDto(
                i.Id,
                i.ProductId,
                i.ProductNameSnapshot,
                i.Quantity,
                i.ActualPurchasePricePerUnit,
                i.LineTotal,
                i.Product?.Barcode?.BarcodeNumber)).ToList(),
            invoice.CreatedByUserId,
            recordedByName,
            invoice.ReceivedByUserId,
            receivedByName,
            cancelledByName);
    }
}
