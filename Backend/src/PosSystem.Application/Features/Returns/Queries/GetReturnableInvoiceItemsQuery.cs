using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Products.Common;
using PosSystem.Application.Features.Returns.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Returns.Queries;

public record GetReturnableInvoiceItemsQuery(string InvoiceIdOrNumber) : IRequest<ReturnableInvoiceLookupDto>;

public class GetReturnableInvoiceItemsQueryHandler : IRequestHandler<GetReturnableInvoiceItemsQuery, ReturnableInvoiceLookupDto>
{
    private readonly IApplicationDbContext _context;

    public GetReturnableInvoiceItemsQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<ReturnableInvoiceLookupDto> Handle(GetReturnableInvoiceItemsQuery request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.InvoiceIdOrNumber))
        {
            throw new BusinessRuleValidationException("INVOICE_IDENTIFIER_REQUIRED", "Invoice ID or Invoice Number is required.");
        }

        var trimmed = request.InvoiceIdOrNumber.Trim();
        var isNumeric = int.TryParse(trimmed, out var numericId);

        var query = _context.SalesInvoices
            .AsNoTracking()
            .Include(i => i.Customer)
            .Include(i => i.Items)
                .ThenInclude(it => it.Product)
            .Include(i => i.Items)
                .ThenInclude(it => it.ProductVariant)
            .Where(i => !i.IsDeleted);

        SalesInvoice? invoice;
        if (isNumeric)
        {
            invoice = await query.FirstOrDefaultAsync(i => i.Id == numericId || i.InvoiceNumber == trimmed, cancellationToken);
        }
        else
        {
            invoice = await query.FirstOrDefaultAsync(i => i.InvoiceNumber == trimmed, cancellationToken);
        }

        if (invoice == null)
        {
            throw new EntityNotFoundException(nameof(SalesInvoice), trimmed);
        }

        if (invoice.Status != SalesInvoiceStatus.Completed)
        {
            throw new BusinessRuleValidationException("INVOICE_NOT_COMPLETED", "Cannot return items from a non-completed or draft invoice.");
        }

        // Query historical returns for this invoice
        var previousReturnItems = await _context.ReturnItems
            .AsNoTracking()
            .Where(ri => ri.Return!.SalesInvoiceId == invoice.Id)
            .GroupBy(ri => ri.SalesInvoiceItemId)
            .Select(g => new
            {
                SalesInvoiceItemId = g.Key,
                TotalReturned = g.Sum(x => x.QuantityReturned)
            })
            .ToDictionaryAsync(x => x.SalesInvoiceItemId, x => x.TotalReturned, cancellationToken);

        var returnableItems = invoice.Items.Select(item =>
        {
            var alreadyReturned = previousReturnItems.TryGetValue(item.Id, out var returnedQty) ? returnedQty : 0m;
            var eligibleQty = Math.Max(0m, item.QuantitySold - alreadyReturned);
            var prodAttrs = item.Product?.AttributesJson;
            var (attrSerial, attrImei) = ProductAttributesSchema.ExtractSerialOrImei(item.AttributesJson);
            var resolvedSerial = item.SerialNumber ?? attrSerial ?? attrImei;
            var variantLabel = item.ProductVariant != null
                ? $"{item.ProductVariant.Size} / {item.ProductVariant.Color} ({item.ProductVariant.VariantSku})"
                : null;
            var isMenuDish = ProductAttributesSchema.ExtractProductKind(prodAttrs ?? item.AttributesJson) == ProductAttributesSchema.ProductKindMenuDish;
            var isColdChain = ProductAttributesSchema.IsColdChainOrInjection(prodAttrs);
            var requiresSerial = ProductAttributesSchema.RequiresSerial(prodAttrs);

            return new ReturnableInvoiceItemDto(
                item.Id,
                item.ProductId,
                item.ProductNameSnapshot,
                item.QuantitySold,
                alreadyReturned,
                eligibleQty,
                item.SellingPricePerUnit,
                item.LineTotal,
                item.ProductVariantId,
                variantLabel,
                resolvedSerial,
                item.BatchNumber,
                isMenuDish,
                isColdChain,
                requiresSerial);
        }).ToList();

        var referenceDate = invoice.CompletedAtUtc ?? invoice.InvoiceDate;
        var daysSinceSale = Math.Max(0, (int)Math.Floor((DateTime.UtcNow - referenceDate).TotalDays));
        const int returnWindowDays = 14;

        return new ReturnableInvoiceLookupDto(
            invoice.Id,
            invoice.InvoiceNumber,
            invoice.InvoiceDate,
            invoice.CustomerId,
            invoice.Customer?.Name,
            invoice.TotalAmount,
            invoice.PaidAmount,
            invoice.RemainingAmount,
            invoice.Status,
            invoice.PaymentStatus,
            returnableItems,
            daysSinceSale,
            daysSinceSale > returnWindowDays,
            returnWindowDays);
    }
}
