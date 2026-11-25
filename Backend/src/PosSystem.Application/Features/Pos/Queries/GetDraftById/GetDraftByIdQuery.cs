using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Pos.Queries.GetDraftById;

public record GetDraftByIdQuery(int Id) : IRequest<SalesInvoiceDraftDto>;

public class GetDraftByIdQueryHandler : IRequestHandler<GetDraftByIdQuery, SalesInvoiceDraftDto>
{
    private readonly IApplicationDbContext _context;

    public GetDraftByIdQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<SalesInvoiceDraftDto> Handle(GetDraftByIdQuery request, CancellationToken cancellationToken)
    {
        var invoice = await _context.SalesInvoices
            .AsNoTracking()
            .Include(i => i.Items)
                .ThenInclude(item => item.Product)
                    .ThenInclude(p => p!.Barcode)
            .Include(i => i.Customer)
            .FirstOrDefaultAsync(i => i.Id == request.Id, cancellationToken);

        if (invoice == null)
        {
            throw new EntityNotFoundException(nameof(SalesInvoice), request.Id);
        }

        if (invoice.Status != SalesInvoiceStatus.Draft)
        {
            throw new BusinessRuleValidationException("NOT_A_DRAFT_INVOICE", "Requested invoice is already completed.");
        }

        return new SalesInvoiceDraftDto(
            invoice.Id,
            invoice.InvoiceNumber,
            invoice.CustomerId,
            invoice.Customer?.Name,
            invoice.TotalAmount,
            invoice.Items.Select(i => new SalesInvoiceDraftItemDto(
                i.ProductId,
                i.ProductNameSnapshot,
                i.QuantitySold,
                i.SellingPricePerUnit,
                i.LineTotal,
                i.Product?.Barcode?.BarcodeNumber,
                i.AttributesJson,
                i.ProductVariantId,
                i.SerialNumber,
                i.BatchNumber,
                i.UnitRate)).ToList(),
            invoice.CreatedAtUtc,
            invoice.Customer?.PhoneNumber,
            invoice.OrderType,
            invoice.Notes);
    }
}
