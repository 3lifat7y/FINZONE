using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Purchases.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Purchases.Commands.CreatePurchaseInvoice;

public record CreatePurchaseInvoiceCommand(
    string InvoiceNumber,
    int SupplierId,
    DateTime InvoiceDate,
    List<PurchaseItemInputDto> Items) : IRequest<PurchaseInvoiceDto>;

public class CreatePurchaseInvoiceCommandValidator : AbstractValidator<CreatePurchaseInvoiceCommand>
{
    public CreatePurchaseInvoiceCommandValidator()
    {
        RuleFor(x => x.InvoiceNumber)
            .NotEmpty().WithMessage("Purchase invoice number is required.")
            .MinimumLength(2).WithMessage("Invoice number must be at least 2 characters.")
            .MaximumLength(100).WithMessage("Invoice number cannot exceed 100 characters.");

        RuleFor(x => x.SupplierId)
            .GreaterThan(0).WithMessage("Valid supplier ID is required.");

        RuleFor(x => x.Items)
            .NotEmpty().WithMessage("At least one purchase item is required.");

        RuleForEach(x => x.Items).ChildRules(item =>
        {
            item.RuleFor(i => i.ProductId).GreaterThan(0).WithMessage("Valid product ID is required.");
            item.RuleFor(i => i.Quantity).GreaterThan(0m).WithMessage("Quantity must be greater than zero.");
            item.RuleFor(i => i.ActualPurchasePricePerUnit).GreaterThanOrEqualTo(0).WithMessage("Purchase price cannot be negative.");
        });
    }
}

public class CreatePurchaseInvoiceCommandHandler : IRequestHandler<CreatePurchaseInvoiceCommand, PurchaseInvoiceDto>
{
    private readonly IApplicationDbContext _context;

    public CreatePurchaseInvoiceCommandHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<PurchaseInvoiceDto> Handle(CreatePurchaseInvoiceCommand request, CancellationToken cancellationToken)
    {
        var trimmedInvoiceNumber = request.InvoiceNumber.Trim();

        // Global uniqueness across entire system (Decision 05)
        var exists = await _context.PurchaseInvoices
            .AnyAsync(p => p.InvoiceNumber.ToLower() == trimmedInvoiceNumber.ToLower(), cancellationToken);

        if (exists)
        {
            throw new BusinessRuleValidationException(
                "INVOICE_NUMBER_ALREADY_EXISTS",
                $"Purchase invoice number '{trimmedInvoiceNumber}' already exists in the system.");
        }

        var supplier = await _context.Suppliers
            .FirstOrDefaultAsync(s => s.Id == request.SupplierId, cancellationToken);

        if (supplier == null)
        {
            throw new EntityNotFoundException(nameof(Supplier), request.SupplierId);
        }

        var productIds = request.Items.Select(i => i.ProductId).Distinct().ToList();
        var products = await _context.Products
            .Include(p => p.Barcode)
            .Where(p => productIds.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id, cancellationToken);

        foreach (var id in productIds)
        {
            if (!products.ContainsKey(id))
            {
                throw new EntityNotFoundException(nameof(Product), id);
            }
        }

        var variantIds = request.Items
            .Where(i => i.ProductVariantId.HasValue)
            .Select(i => i.ProductVariantId!.Value)
            .Distinct()
            .ToList();

        var variants = variantIds.Any()
            ? await _context.ProductVariants
                .Where(v => variantIds.Contains(v.Id))
                .ToDictionaryAsync(v => v.Id, cancellationToken)
            : new Dictionary<int, ProductVariant>();

        foreach (var item in request.Items)
        {
            if (item.ProductVariantId.HasValue)
            {
                if (!variants.TryGetValue(item.ProductVariantId.Value, out var v) || v.ProductId != item.ProductId)
                {
                    throw new BusinessRuleValidationException(
                        "INVALID_PRODUCT_VARIANT",
                        $"المتغير المختار ({item.ProductVariantId}) غير مرتبط بالمنتج المطلوب.");
                }
            }
        }

        var invoice = new PurchaseInvoice(trimmedInvoiceNumber, request.SupplierId, request.InvoiceDate);

        foreach (var item in request.Items)
        {
            var product = products[item.ProductId];
            invoice.AddItem(
                item.ProductId,
                product.Name,
                item.Quantity,
                item.ActualPurchasePricePerUnit,
                item.ProductVariantId,
                item.BatchNumber,
                item.ExpiryDate,
                PurchaseItemMapper.SerializeSerials(item.SerialNumbers));
        }

        _context.PurchaseInvoices.Add(invoice);
        await _context.SaveChangesAsync(cancellationToken);

        return new PurchaseInvoiceDto(
            invoice.Id,
            invoice.InvoiceNumber,
            invoice.SupplierId,
            supplier.Name,
            invoice.InvoiceDate,
            invoice.TotalAmount,
            invoice.Status,
            invoice.ReceivedAtUtc,
            invoice.CancelledAtUtc,
            invoice.CancelledByUserId,
            invoice.CancellationReason,
            invoice.CreatedAtUtc,
            invoice.Items.Select(i => PurchaseItemMapper.ToDto(
                i,
                products.TryGetValue(i.ProductId, out var prod) ? prod.Barcode?.BarcodeNumber : null)).ToList());
    }
}
