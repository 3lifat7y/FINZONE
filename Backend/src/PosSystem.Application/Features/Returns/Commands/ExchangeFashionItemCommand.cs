using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Returns.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Returns.Commands;

public record ExchangeFashionItemCommand(
    int OriginalSalesInvoiceId,
    int OriginalSalesInvoiceItemId,
    decimal Quantity,
    int ReplacementProductId,
    int? ReplacementVariantId,
    string SettlementPaymentMethod,
    string? Reason = null,
    bool AllowExpiredWindowOverride = false) : IRequest<ExchangeFashionItemResultDto>;

public record ExchangeFashionItemResultDto(
    int ReturnId,
    string ReturnNumber,
    int ExchangeInvoiceId,
    string ExchangeInvoiceNumber,
    decimal ReturnedValue,
    decimal ReplacementValue,
    decimal NetDifferenceAmount,
    string SettlementDirection,
    bool WasBeyondReturnWindow,
    int DaysSinceOriginalSale);

public class ExchangeFashionItemCommandValidator : AbstractValidator<ExchangeFashionItemCommand>
{
    public ExchangeFashionItemCommandValidator()
    {
        RuleFor(x => x.OriginalSalesInvoiceId).GreaterThan(0);
        RuleFor(x => x.OriginalSalesInvoiceItemId).GreaterThan(0);
        RuleFor(x => x.Quantity).GreaterThan(0m);
        RuleFor(x => x.ReplacementProductId).GreaterThan(0);
        RuleFor(x => x.SettlementPaymentMethod)
            .NotEmpty()
            .Must(m => PaymentMethod.All.Contains(m))
            .WithMessage("Supported payment methods: Cash, ElectronicWallet.");
    }
}

public class ExchangeFashionItemCommandHandler : IRequestHandler<ExchangeFashionItemCommand, ExchangeFashionItemResultDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IInventoryService _inventoryService;
    private readonly IReturnInvoiceNumberGenerator _returnNumberGenerator;
    private readonly ISalesInvoiceNumberGenerator _salesNumberGenerator;
    private readonly ICurrentUserService _currentUserService;

    public ExchangeFashionItemCommandHandler(
        IApplicationDbContext context,
        IInventoryService inventoryService,
        IReturnInvoiceNumberGenerator returnNumberGenerator,
        ISalesInvoiceNumberGenerator salesNumberGenerator,
        ICurrentUserService currentUserService)
    {
        _context = context;
        _inventoryService = inventoryService;
        _returnNumberGenerator = returnNumberGenerator;
        _salesNumberGenerator = salesNumberGenerator;
        _currentUserService = currentUserService;
    }

    public async Task<ExchangeFashionItemResultDto> Handle(ExchangeFashionItemCommand request, CancellationToken cancellationToken)
    {
        await using var transaction = await _context.BeginTransactionAsync(cancellationToken);
        try
        {
            var originalInvoice = await _context.SalesInvoices
                .Include(i => i.Items)
                .FirstOrDefaultAsync(i => i.Id == request.OriginalSalesInvoiceId && !i.IsDeleted, cancellationToken);

            if (originalInvoice == null)
                throw new EntityNotFoundException(nameof(SalesInvoice), request.OriginalSalesInvoiceId);

            if (originalInvoice.Status != SalesInvoiceStatus.Completed)
                throw new BusinessRuleValidationException("INVOICE_NOT_COMPLETED", "لا يمكن الاستبدال من فاتورة غير مكتملة.");

            var originalItem = originalInvoice.Items.FirstOrDefault(i => i.Id == request.OriginalSalesInvoiceItemId);
            if (originalItem == null)
                throw new BusinessRuleValidationException("INVALID_INVOICE_ITEM", "الصنف المطلوب استبداله لا ينتمي للفاتورة المحددة.");

            var previouslyReturned = await _context.ReturnItems
                .Where(ri => ri.SalesInvoiceItemId == originalItem.Id && !ri.Return!.IsDeleted)
                .SumAsync(ri => ri.QuantityReturned, cancellationToken);

            var eligible = originalItem.QuantitySold - previouslyReturned;
            if (request.Quantity > eligible)
                throw new BusinessRuleValidationException("OVER_RETURN_PREVENTED", $"الكمية المؤهلة للاستبدال هي {eligible} فقط.");

            var referenceDate = originalInvoice.CompletedAtUtc ?? originalInvoice.InvoiceDate;
            var daysSinceSale = Math.Max(0, (int)Math.Floor((DateTime.UtcNow - referenceDate).TotalDays));
            var beyondWindow = daysSinceSale > 14;

            if (beyondWindow && !request.AllowExpiredWindowOverride)
            {
                throw new BusinessRuleValidationException(
                    "RETURN_WINDOW_EXPIRED",
                    $"تجاوزت الفاتورة مهلة الاستبدال القياسية (14 يوماً - مضى {daysSinceSale} يوماً). يتطلب موافقة استثنائية.");
            }

            var replacementProduct = await _context.Products
                .FirstOrDefaultAsync(p => p.Id == request.ReplacementProductId, cancellationToken);
            if (replacementProduct == null)
                throw new EntityNotFoundException(nameof(Product), request.ReplacementProductId);

            ProductVariant? replacementVariant = null;
            if (request.ReplacementVariantId.HasValue)
            {
                replacementVariant = await _context.ProductVariants
                    .FirstOrDefaultAsync(v => v.Id == request.ReplacementVariantId.Value && v.ProductId == replacementProduct.Id, cancellationToken);
                if (replacementVariant == null)
                    throw new BusinessRuleValidationException("INVALID_PRODUCT_VARIANT", "المتغير المختار للاستبدال غير مرتبط بالموديل.");
            }

            var now = DateTime.UtcNow;
            var userId = _currentUserService.UserId ?? 1;

            // 1. Record Return and restore original variant stock
            var returnNumber = await _returnNumberGenerator.GenerateReturnNumberAsync(cancellationToken);
            var returnEntity = new Return(
                returnNumber,
                originalInvoice.Id,
                userId,
                now,
                request.SettlementPaymentMethod,
                string.IsNullOrWhiteSpace(request.Reason) ? "استبدال مقاس / موديل مباشر" : request.Reason);

            returnEntity.AddItem(
                originalItem.Id,
                originalItem.ProductId,
                originalItem.ProductNameSnapshot,
                request.Quantity,
                originalItem.SellingPricePerUnit,
                originalItem.ProductVariantId,
                originalItem.SerialNumber,
                ReturnDisposition.Exchange,
                restockToInventory: true);

            await _inventoryService.InitializeOrIncrementStockAsync(
                originalItem.ProductId,
                request.Quantity,
                originalItem.ProductVariantId,
                cancellationToken);

            // 2. Record Replacement invoice & deduct replacement variant stock
            var replacementPrice = replacementVariant?.PriceOverride ?? replacementProduct.SellingPrice;
            var exchangeInvoiceNumber = await _salesNumberGenerator.GenerateInvoiceNumberAsync(cancellationToken);
            var exchangeInvoice = new SalesInvoice(
                exchangeInvoiceNumber,
                userId,
                now,
                originalInvoice.CustomerId,
                orderType: null,
                notes: $"استبدال من فاتورة #{originalInvoice.InvoiceNumber}");

            var variantDisplay = replacementVariant != null
                ? $"{replacementProduct.Name} ({replacementVariant.Size} / {replacementVariant.Color})"
                : replacementProduct.Name;

            exchangeInvoice.AddItem(
                replacementProduct.Id,
                variantDisplay,
                request.Quantity,
                replacementPrice,
                replacementProduct.DefaultPurchasePrice,
                attributesJson: null,
                productVariantId: replacementVariant?.Id);

            await _inventoryService.DeductStockAtomicAsync(
                new[] { new StockDeductionItem(replacementProduct.Id, request.Quantity, replacementVariant?.Id) },
                cancellationToken);

            exchangeInvoice.Complete(now, userId);

            var returnedValue = returnEntity.TotalRefundAmount;
            var replacementValue = exchangeInvoice.TotalAmount;
            var difference = replacementValue - returnedValue;

            if (difference > 0)
            {
                exchangeInvoice.AddPayment(returnedValue, request.SettlementPaymentMethod, userId, now);
                exchangeInvoice.AddPayment(difference, request.SettlementPaymentMethod, userId, now);
            }
            else if (replacementValue > 0)
            {
                exchangeInvoice.AddPayment(replacementValue, request.SettlementPaymentMethod, userId, now);
            }

            _context.Returns.Add(returnEntity);
            _context.SalesInvoices.Add(exchangeInvoice);
            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return new ExchangeFashionItemResultDto(
                returnEntity.Id,
                returnEntity.ReturnNumber,
                exchangeInvoice.Id,
                exchangeInvoice.InvoiceNumber,
                returnedValue,
                replacementValue,
                Math.Abs(difference),
                difference > 0 ? "CustomerPays" : (difference < 0 ? "StoreRefunds" : "Even"),
                beyondWindow,
                daysSinceSale);
        }
        catch
        {
            await transaction.RollbackAsync(cancellationToken);
            throw;
        }
    }
}
