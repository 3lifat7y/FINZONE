using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Products.Common;
using PosSystem.Application.Features.Purchases.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Purchases.Commands.ConfirmPurchaseReceiving;

public record ConfirmPurchaseReceivingCommand(int Id) : IRequest<PurchaseInvoiceDto>;

public class ConfirmPurchaseReceivingCommandValidator : AbstractValidator<ConfirmPurchaseReceivingCommand>
{
    public ConfirmPurchaseReceivingCommandValidator()
    {
        RuleFor(x => x.Id).GreaterThan(0).WithMessage("Valid purchase invoice ID is required.");
    }
}

public class ConfirmPurchaseReceivingCommandHandler : IRequestHandler<ConfirmPurchaseReceivingCommand, PurchaseInvoiceDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;
    private readonly ITimeZoneService? _timeZoneService;

    public ConfirmPurchaseReceivingCommandHandler(
        IApplicationDbContext context,
        ICurrentUserService currentUserService,
        ITimeZoneService? timeZoneService = null)
    {
        _context = context;
        _currentUserService = currentUserService;
        _timeZoneService = timeZoneService;
    }

    public async Task<PurchaseInvoiceDto> Handle(ConfirmPurchaseReceivingCommand request, CancellationToken cancellationToken)
    {
        var invoice = await _context.PurchaseInvoices
            .Include(p => p.Supplier)
            .Include(p => p.Items)
                .ThenInclude(i => i.Product)
                    .ThenInclude(pr => pr!.Barcode)
            .Include(p => p.Items)
                .ThenInclude(i => i.ProductVariant)
            .Include(p => p.CreatedByUser)
            .Include(p => p.ReceivedByUser)
            .Include(p => p.CancelledByUser)
            .FirstOrDefaultAsync(p => p.Id == request.Id, cancellationToken);

        if (invoice == null)
        {
            throw new EntityNotFoundException(nameof(PurchaseInvoice), request.Id);
        }

        var now = DateTime.UtcNow;
        var currentUserId = _currentUserService.UserId ?? 1;
        var cairoToday = _timeZoneService != null
            ? _timeZoneService.ConvertToCairoLocal(now).Date
            : TimeZoneInfo.ConvertTimeFromUtc(now, TimeZoneInfo.Utc).Date;

        var rawIndustryCode = await _context.TenantIndustryProfiles
            .AsNoTracking()
            .OrderByDescending(p => p.UpdatedAtUtc)
            .Select(p => p.IndustryCode)
            .FirstOrDefaultAsync(cancellationToken);
        var industryCode = ProductAttributesSchema.NormalizeIndustryCode(rawIndustryCode);

        // Pre-validate batches & serials prior to confirming invoice receipt
        var allRequestedSerials = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var item in invoice.Items)
        {
            var prod = item.Product;
            var attrs = prod?.AttributesJson;
            var productKind = ProductAttributesSchema.ExtractProductKind(attrs);
            var isPharmacy = industryCode == "HEALTHCARE_PHARMACY";

            if (isPharmacy && productKind == ProductAttributesSchema.ProductKindStockItem)
            {
                if (string.IsNullOrWhiteSpace(item.BatchNumber) || !item.ExpiryDate.HasValue)
                {
                    throw new BusinessRuleValidationException(
                        "BATCH_AND_EXPIRY_REQUIRED",
                        $"في نشاط الصيدليات يجب إدخال رقم التشغيلة وتاريخ الانتهاء للدواء '{item.ProductNameSnapshot}' قبل تأكيد الاستلام.");
                }
            }
            else if (ProductAttributesSchema.RequiresExpiry(attrs) && !item.ExpiryDate.HasValue)
            {
                throw new BusinessRuleValidationException(
                    "EXPIRY_DATE_REQUIRED",
                    $"الصنف '{item.ProductNameSnapshot}' يتطلب تحديد تاريخ انتهاء الصلاحية قبل الاستلام.");
            }

            if (item.ExpiryDate.HasValue && item.ExpiryDate.Value.Date <= cairoToday)
            {
                throw new BusinessRuleValidationException(
                    "EXPIRED_PURCHASE_REJECTED",
                    $"لا يمكن استلام تشغيلة منتهية الصلاحية للصنف '{item.ProductNameSnapshot}' (تاريخ الانتهاء: {item.ExpiryDate.Value:yyyy-MM-dd}).");
            }

            if (ProductAttributesSchema.RequiresSerial(attrs))
            {
                if (item.Quantity != Math.Floor(item.Quantity))
                {
                    throw new BusinessRuleValidationException(
                        "SERIAL_QUANTITY_MUST_BE_INTEGER",
                        $"الأصناف المسلسلة مثل '{item.ProductNameSnapshot}' يجب استلامها بكميات صحيحة بدون كسور.");
                }

                var serials = PurchaseItemMapper.DeserializeSerials(item.SerialNumbersJson) ?? new List<string>();
                if (serials.Count != (int)item.Quantity)
                {
                    throw new BusinessRuleValidationException(
                        "SERIAL_COUNT_MISMATCH",
                        $"الصنف '{item.ProductNameSnapshot}' يتطلب مسح {(int)item.Quantity} رقم سيريال مطابق تماماً للكمية الموردة.");
                }

                foreach (var serial in serials)
                {
                    if (!allRequestedSerials.Add(serial))
                    {
                        throw new BusinessRuleValidationException(
                            "DUPLICATE_SERIAL_NUMBER",
                            $"رقم السيريال '{serial}' مكرر داخل نفس فاتورة التوريد.");
                    }
                }
            }
        }

        if (allRequestedSerials.Any())
        {
            var existingSerials = await _context.InventorySerialUnits
                .AsNoTracking()
                .Where(u => allRequestedSerials.Contains(u.SerialNumber))
                .Select(u => u.SerialNumber)
                .ToListAsync(cancellationToken);

            if (existingSerials.Any())
            {
                throw new BusinessRuleValidationException(
                    "DUPLICATE_SERIAL_NUMBER",
                    $"رقم السيريال '{existingSerials[0]}' مسجل مسبقاً في المخزون.");
            }
        }

        // Transition status to Received
        invoice.ConfirmReceiving(now, currentUserId);

        // First-receiving inventory initialization / increment (Decision 11), keyed by (ProductId, ProductVariantId)
        foreach (var item in invoice.Items)
        {
            var inventoryItem = await _context.InventoryItems
                .FirstOrDefaultAsync(i => i.ProductId == item.ProductId && i.ProductVariantId == item.ProductVariantId, cancellationToken);

            if (inventoryItem == null)
            {
                inventoryItem = new InventoryItem(item.ProductId, item.Quantity, now, item.ProductVariantId);
                _context.InventoryItems.Add(inventoryItem);
            }
            else
            {
                inventoryItem.Increment(item.Quantity, now);
            }

            if (item.ExpiryDate.HasValue || !string.IsNullOrWhiteSpace(item.BatchNumber))
            {
                var batchNo = string.IsNullOrWhiteSpace(item.BatchNumber)
                    ? $"B-{invoice.InvoiceNumber}-{item.ProductId}"
                    : item.BatchNumber.Trim();

                var batch = new InventoryBatch(
                    item.ProductId,
                    batchNo,
                    item.ExpiryDate,
                    item.Quantity,
                    invoice.Id,
                    now);
                _context.InventoryBatches.Add(batch);
            }

            var serials = PurchaseItemMapper.DeserializeSerials(item.SerialNumbersJson);
            if (serials != null && serials.Any() && ProductAttributesSchema.RequiresSerial(item.Product?.AttributesJson))
            {
                foreach (var serial in serials)
                {
                    var serialUnit = new InventorySerialUnit(
                        item.ProductId,
                        serial,
                        imei: null,
                        purchaseInvoiceId: invoice.Id);
                    _context.InventorySerialUnits.Add(serialUnit);
                }
            }
        }

        await _context.SaveChangesAsync(cancellationToken);

        var recordedByName = invoice.CreatedByUser?.FullName
            ?? (!string.IsNullOrWhiteSpace(invoice.CreatedByUser?.Username)
                ? invoice.CreatedByUser.Username
                : (invoice.CreatedByUserId == 1 ? "المدير العام" : null));

        var receivedByName = invoice.ReceivedByUser?.FullName
            ?? (!string.IsNullOrWhiteSpace(invoice.ReceivedByUser?.Username)
                ? invoice.ReceivedByUser.Username
                : null);

        var cancelledByName = invoice.CancelledByUser?.FullName
            ?? (!string.IsNullOrWhiteSpace(invoice.CancelledByUser?.Username)
                ? invoice.CancelledByUser.Username
                : null);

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
            invoice.Items.Select(i => PurchaseItemMapper.ToDto(i)).ToList(),
            invoice.CreatedByUserId,
            recordedByName,
            invoice.ReceivedByUserId,
            receivedByName,
            cancelledByName);
    }
}
