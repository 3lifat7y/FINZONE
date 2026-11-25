using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Products.Common;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Pos.Commands.SaveSalesDraft;

public record SaveSalesDraftCommand(
    int? Id,
    int? CustomerId,
    List<DraftItemInput> Items,
    string? OrderType = null,
    string? Notes = null,
    int? RestaurantTableId = null) : IRequest<SalesInvoiceDraftDto>;

public class SaveSalesDraftCommandValidator : AbstractValidator<SaveSalesDraftCommand>
{
    public SaveSalesDraftCommandValidator()
    {
        RuleFor(x => x.Items)
            .NotNull().WithMessage("Draft items list cannot be null.");

        RuleFor(x => x.OrderType)
            .MaximumLength(30).WithMessage("Order type cannot exceed 30 characters.")
            .Must(ot => string.IsNullOrEmpty(ot) ||
                        string.Equals(ot, "DineIn", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(ot, "Takeaway", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(ot, "Delivery", StringComparison.OrdinalIgnoreCase))
            .WithMessage("Order type must be one of: DineIn, Takeaway, Delivery.");

        RuleFor(x => x.Notes)
            .MaximumLength(500).WithMessage("Notes cannot exceed 500 characters.");

        RuleForEach(x => x.Items).ChildRules(item =>
        {
            item.RuleFor(i => i.ProductId).GreaterThan(0).WithMessage("Valid product ID is required.");
            item.RuleFor(i => i.QuantitySold).GreaterThan(0m).WithMessage("Quantity sold must be greater than zero.");
            item.RuleFor(i => i.AttributesJson).MaximumLength(2048).WithMessage("Attributes JSON cannot exceed 2048 characters.");
            item.When(i => i.UnitSellingPriceOverride.HasValue, () =>
            {
                item.RuleFor(i => i.UnitSellingPriceOverride!.Value)
                    .GreaterThanOrEqualTo(0m)
                    .WithMessage("Unit selling price override cannot be negative.");
            });
        });
    }
}

public class SaveSalesDraftCommandHandler : IRequestHandler<SaveSalesDraftCommand, SalesInvoiceDraftDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;
    private readonly ISalesInvoiceNumberGenerator _numberGenerator;

    public SaveSalesDraftCommandHandler(
        IApplicationDbContext context,
        ICurrentUserService currentUserService,
        ISalesInvoiceNumberGenerator numberGenerator)
    {
        _context = context;
        _currentUserService = currentUserService;
        _numberGenerator = numberGenerator;
    }

    public async Task<SalesInvoiceDraftDto> Handle(SaveSalesDraftCommand request, CancellationToken cancellationToken)
    {
        var currentUserId = _currentUserService.UserId;
        var cashierUserId = currentUserId ?? 1;

        if (request.CustomerId.HasValue)
        {
            var customerExists = await _context.Customers.AnyAsync(c => c.Id == request.CustomerId.Value, cancellationToken);
            if (!customerExists)
            {
                throw new EntityNotFoundException(nameof(Customer), request.CustomerId.Value);
            }
        }

        // Fetch products for line snapshots
        var productIds = request.Items.Select(i => i.ProductId).Distinct().ToList();
        var products = await _context.Products
            .Include(p => p.Barcode)
            .Where(p => productIds.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id, cancellationToken);

        foreach (var pid in productIds)
        {
            if (!products.ContainsKey(pid))
            {
                throw new EntityNotFoundException(nameof(Product), pid);
            }
        }

        string? normalizedOrderType = request.OrderType?.Trim();
        if (!string.IsNullOrEmpty(normalizedOrderType))
        {
            if (string.Equals(normalizedOrderType, "DineIn", StringComparison.OrdinalIgnoreCase))
                normalizedOrderType = "DineIn";
            else if (string.Equals(normalizedOrderType, "Takeaway", StringComparison.OrdinalIgnoreCase))
                normalizedOrderType = "Takeaway";
            else if (string.Equals(normalizedOrderType, "Delivery", StringComparison.OrdinalIgnoreCase))
                normalizedOrderType = "Delivery";
        }

        SalesInvoice invoice;

        if (request.Id.HasValue && request.Id.Value > 0)
        {
            var existingInvoice = await _context.SalesInvoices
                .Include(i => i.Items)
                .Include(i => i.Customer)
                .FirstOrDefaultAsync(i => i.Id == request.Id.Value, cancellationToken);

            if (existingInvoice == null)
            {
                throw new EntityNotFoundException(nameof(SalesInvoice), request.Id.Value);
            }

            if (existingInvoice.Status != SalesInvoiceStatus.Draft)
            {
                throw new BusinessRuleValidationException("ONLY_DRAFTS_CAN_BE_EDITED", "Completed sales invoices cannot be modified.");
            }

            existingInvoice.SetCustomer(request.CustomerId);
            existingInvoice.SetOrderType(normalizedOrderType);
            existingInvoice.SetNotes(request.Notes);
            existingInvoice.ClearItems();
            invoice = existingInvoice;
        }
        else
        {
            var invoiceNumber = await _numberGenerator.GenerateInvoiceNumberAsync(cancellationToken);
            invoice = new SalesInvoice(
                invoiceNumber,
                cashierUserId,
                DateTime.UtcNow,
                request.CustomerId);

            invoice.SetOrderType(normalizedOrderType);
            invoice.SetNotes(request.Notes);

            if (currentUserId.HasValue)
            {
                invoice.CreatedByUserId = currentUserId.Value;
            }

            _context.SalesInvoices.Add(invoice);
        }

        decimal? customerDiscountRate = null;
        if (request.CustomerId.HasValue && request.CustomerId.Value > 0)
        {
            customerDiscountRate = await _context.Customers
                .AsNoTracking()
                .Where(c => c.Id == request.CustomerId.Value)
                .Select(c => c.DiscountRate)
                .FirstOrDefaultAsync(cancellationToken);
        }

        // Resolve variants if supplied on items or inside attributesJson
        var variantIds = request.Items
            .Select(i => i.ProductVariantId ?? ProductAttributesSchema.ExtractProductVariantId(i.AttributesJson))
            .Where(id => id.HasValue)
            .Select(id => id!.Value)
            .Distinct()
            .ToList();

        var variants = variantIds.Any()
            ? await _context.ProductVariants
                .AsNoTracking()
                .Where(v => variantIds.Contains(v.Id))
                .ToDictionaryAsync(v => v.Id, cancellationToken)
            : new Dictionary<int, ProductVariant>();

        foreach (var itemInput in request.Items)
        {
            var product = products[itemInput.ProductId];
            var resolvedVariantId = itemInput.ProductVariantId ?? ProductAttributesSchema.ExtractProductVariantId(itemInput.AttributesJson);
            ProductVariant? resolvedVariant = null;
            if (resolvedVariantId.HasValue)
            {
                if (!variants.TryGetValue(resolvedVariantId.Value, out resolvedVariant) || resolvedVariant.ProductId != product.Id)
                {
                    throw new BusinessRuleValidationException(
                        "INVALID_PRODUCT_VARIANT",
                        $"المتغير المحدد ({resolvedVariantId.Value}) لا يخص الموديل '{product.Name}'.");
                }
            }

            var unitSellingPrice = resolvedVariant?.PriceOverride ?? product.SellingPrice;

            if (itemInput.UnitSellingPriceOverride.HasValue)
            {
                var hasRestaurantAddOnsOrSize =
                    !string.IsNullOrWhiteSpace(itemInput.AttributesJson) &&
                    (itemInput.AttributesJson.Contains("\"addOns\"", StringComparison.OrdinalIgnoreCase) ||
                     itemInput.AttributesJson.Contains("\"size\"", StringComparison.OrdinalIgnoreCase));

                var hasActivePromo = await _context.PromotionRules
                    .AsNoTracking()
                    .AnyAsync(r => r.IsActive && (r.ProductId == product.Id || (product.CategoryId.HasValue && r.CategoryId == product.CategoryId.Value)), cancellationToken);

                var allowPriceOverride =
                    ProductAttributesSchema.ExtractAllowOpenPrice(product.AttributesJson) ||
                    ProductAttributesSchema.ExtractProductKind(product.AttributesJson) == ProductAttributesSchema.ProductKindMenuDish ||
                    (hasRestaurantAddOnsOrSize && itemInput.UnitSellingPriceOverride.Value >= product.SellingPrice) ||
                    hasActivePromo;

                if (!allowPriceOverride)
                {
                    throw new BusinessRuleValidationException(
                        "OPEN_PRICE_NOT_ALLOWED",
                        $"الصنف '{product.Name}' مسعّر بسعر ثابت ولا يسمح بتعديل سعر الوحدة يدوياً.");
                }

                unitSellingPrice = itemInput.UnitSellingPriceOverride.Value;
            }
            else if (customerDiscountRate.HasValue && customerDiscountRate.Value > 0m && customerDiscountRate.Value <= 100m)
            {
                unitSellingPrice = Math.Round(unitSellingPrice * (1m - customerDiscountRate.Value / 100m), 2, MidpointRounding.AwayFromZero);
            }

            var (attrSerial, attrImei) = ProductAttributesSchema.ExtractSerialOrImei(itemInput.AttributesJson);
            var resolvedSerial = !string.IsNullOrWhiteSpace(itemInput.SerialNumber)
                ? itemInput.SerialNumber.Trim().ToUpperInvariant()
                : (attrSerial ?? attrImei);
            var resolvedBatch = !string.IsNullOrWhiteSpace(itemInput.BatchNumber)
                ? itemInput.BatchNumber.Trim()
                : ProductAttributesSchema.ExtractBatchNumber(itemInput.AttributesJson);

            invoice.AddItem(
                product.Id,
                product.Name,
                itemInput.QuantitySold,
                unitSellingPrice,
                product.DefaultPurchasePrice,
                itemInput.AttributesJson ?? product.AttributesJson,
                resolvedVariantId,
                resolvedSerial,
                resolvedBatch,
                itemInput.UnitRate);
        }

        await _context.SaveChangesAsync(cancellationToken);

        if (request.RestaurantTableId.HasValue && request.RestaurantTableId.Value > 0)
        {
            var table = await _context.RestaurantTables
                .FirstOrDefaultAsync(t => t.Id == request.RestaurantTableId.Value, cancellationToken);
            if (table != null)
            {
                table.AssignDraft(invoice.Id);
                await _context.SaveChangesAsync(cancellationToken);
            }
        }

        string? customerName = null;
        if (invoice.CustomerId.HasValue)
        {
            customerName = await _context.Customers
                .Where(c => c.Id == invoice.CustomerId.Value)
                .Select(c => c.Name)
                .FirstOrDefaultAsync(cancellationToken);
        }

        return new SalesInvoiceDraftDto(
            invoice.Id,
            invoice.InvoiceNumber,
            invoice.CustomerId,
            customerName,
            invoice.TotalAmount,
            invoice.Items.Select(i => new SalesInvoiceDraftItemDto(
                i.ProductId,
                i.ProductNameSnapshot,
                i.QuantitySold,
                i.SellingPricePerUnit,
                i.LineTotal,
                products.TryGetValue(i.ProductId, out var pr) ? pr.Barcode?.BarcodeNumber : null,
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
