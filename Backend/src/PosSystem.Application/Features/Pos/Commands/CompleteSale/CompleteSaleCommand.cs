using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Products.Common;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Pos.Commands.CompleteSale;

public record CompleteSaleCommand(
    int DraftInvoiceId,
    List<PaymentInput>? Payments = null) : IRequest<CompleteSaleResultDto>;

public class CompleteSaleCommandValidator : AbstractValidator<CompleteSaleCommand>
{
    public CompleteSaleCommandValidator()
    {
        RuleFor(x => x.DraftInvoiceId).GreaterThan(0).WithMessage("Valid draft invoice ID is required.");

        When(x => x.Payments != null && x.Payments.Any(), () =>
        {
            RuleForEach(x => x.Payments).ChildRules(p =>
            {
                p.RuleFor(x => x.Amount).GreaterThan(0m).WithMessage("Payment amount must be greater than zero.");
                p.RuleFor(x => x.PaymentMethod)
                    .NotEmpty().WithMessage("Payment method is required.")
                    .Must(m => PaymentMethod.All.Contains(m))
                    .WithMessage("Supported payment methods: Cash, ElectronicWallet.");
            });
        });
    }
}

public class CompleteSaleCommandHandler : IRequestHandler<CompleteSaleCommand, CompleteSaleResultDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IInventoryService _inventoryService;
    private readonly ICurrentUserService _currentUserService;
    private readonly ITimeZoneService? _timeZoneService;

    public CompleteSaleCommandHandler(
        IApplicationDbContext context,
        IInventoryService inventoryService,
        ICurrentUserService currentUserService,
        ITimeZoneService? timeZoneService = null)
    {
        _context = context;
        _inventoryService = inventoryService;
        _currentUserService = currentUserService;
        _timeZoneService = timeZoneService;
    }

    public async Task<CompleteSaleResultDto> Handle(CompleteSaleCommand request, CancellationToken cancellationToken)
    {
        await using var transaction = await _context.BeginTransactionAsync(cancellationToken);
        try
        {
            var invoice = await _context.SalesInvoices
                .Include(i => i.Items)
                .Include(i => i.Payments)
                .Include(i => i.Customer)
                .FirstOrDefaultAsync(i => i.Id == request.DraftInvoiceId, cancellationToken);

            if (invoice == null)
            {
                throw new EntityNotFoundException(nameof(SalesInvoice), request.DraftInvoiceId);
            }

            if (invoice.Status != SalesInvoiceStatus.Draft)
            {
                throw new BusinessRuleValidationException("INVOICE_ALREADY_COMPLETED", "Invoice is already completed.");
            }

            if (!invoice.Items.Any())
            {
                throw new BusinessRuleValidationException("CANNOT_COMPLETE_EMPTY_INVOICE", "Cannot complete a sales invoice without line items.");
            }

            // Validate initial payment sum does not exceed total amount
            var initialPayments = request.Payments ?? new List<PaymentInput>();
            var totalInitialPayment = initialPayments.Sum(p => p.Amount);
            if (totalInitialPayment > invoice.TotalAmount)
            {
                throw new BusinessRuleValidationException("OVERPAYMENT_NOT_ALLOWED", "Total payments cannot exceed invoice total amount.");
            }

            var cashierUserId = _currentUserService.UserId ?? 1;
            var now = DateTime.UtcNow;
            var cairoToday = _timeZoneService != null
                ? _timeZoneService.ConvertToCairoLocal(now).Date
                : TimeZoneInfo.ConvertTimeFromUtc(now, TimeZoneInfo.Utc).Date;

            var rawIndustryCode = await _context.TenantIndustryProfiles
                .AsNoTracking()
                .OrderByDescending(p => p.UpdatedAtUtc)
                .Select(p => p.IndustryCode)
                .FirstOrDefaultAsync(cancellationToken);
            var industryCode = ProductAttributesSchema.NormalizeIndustryCode(rawIndustryCode);
            var isPharmacy = industryCode == "HEALTHCARE_PHARMACY";

            var pids = invoice.Items.Select(i => i.ProductId).Distinct().ToList();
            var products = await _context.Products
                .AsNoTracking()
                .Where(p => pids.Contains(p.Id))
                .ToDictionaryAsync(p => p.Id, cancellationToken);

            // Mandatory serial/IMEI enforcement + InventorySerialUnit lifecycle tracking (4.5)
            var serialToSoldItems = new List<(string Serial, SalesInvoiceItem LineItem, Product Prod)>();
            foreach (var item in invoice.Items)
            {
                if (products.TryGetValue(item.ProductId, out var prod))
                {
                    var (attrSerial, attrImei) = ProductAttributesSchema.ExtractSerialOrImei(item.AttributesJson);
                    var resolvedSerial = !string.IsNullOrWhiteSpace(item.SerialNumber) ? item.SerialNumber.Trim().ToUpperInvariant() : (attrSerial ?? attrImei);

                    if (ProductAttributesSchema.RequiresSerial(prod.AttributesJson) && string.IsNullOrWhiteSpace(resolvedSerial))
                    {
                        throw new BusinessRuleValidationException(
                            "SERIAL_NUMBER_REQUIRED",
                            $"الصنف '{prod.Name}' يتطلب تسجيل رقم السيريال / IMEI قبل إتمام عملية البيع.");
                    }

                    if (!string.IsNullOrWhiteSpace(resolvedSerial))
                    {
                        serialToSoldItems.Add((resolvedSerial, item, prod));
                    }
                }
            }

            if (serialToSoldItems.Any())
            {
                var serialNumbers = serialToSoldItems.Select(x => x.Serial).Distinct().ToList();
                var dbSerialUnits = await _context.InventorySerialUnits
                    .Where(u => serialNumbers.Contains(u.SerialNumber))
                    .ToDictionaryAsync(u => u.SerialNumber, StringComparer.OrdinalIgnoreCase, cancellationToken);

                foreach (var (serial, lineItem, prod) in serialToSoldItems)
                {
                    if (dbSerialUnits.TryGetValue(serial, out var serialUnit))
                    {
                        if (serialUnit.ProductId != lineItem.ProductId)
                        {
                            throw new BusinessRuleValidationException(
                                "SERIAL_PRODUCT_MISMATCH",
                                $"رقم السيريال '{serial}' لا يخص الجهاز '{prod.Name}'.");
                        }

                        var warrantyMonths = ProductAttributesSchema.ExtractWarrantyMonths(prod.AttributesJson);
                        serialUnit.MarkSold(invoice.Id, invoice.CustomerId, now, warrantyMonths);
                    }
                }
            }

            // FEFO Batch Deduction & Strict Expiry Block for Pharmacy (4.2 & 4.4)
            var activeBatches = await _context.InventoryBatches
                .Where(b => pids.Contains(b.ProductId) && b.RemainingQuantity > 0)
                .OrderBy(b => b.ExpiryDate ?? DateTime.MaxValue)
                .ThenBy(b => b.ReceivedAtUtc)
                .ToListAsync(cancellationToken);

            var batchesByProduct = activeBatches.GroupBy(b => b.ProductId).ToDictionary(g => g.Key, g => g.ToList());

            foreach (var item in invoice.Items)
            {
                if (products.TryGetValue(item.ProductId, out var prod) &&
                    ProductAttributesSchema.IsStockExempt(prod.AttributesJson))
                {
                    continue;
                }

                if (!batchesByProduct.TryGetValue(item.ProductId, out var productBatches) || !productBatches.Any())
                {
                    continue;
                }

                var selectedBatchNumber = !string.IsNullOrWhiteSpace(item.BatchNumber)
                    ? item.BatchNumber.Trim()
                    : ProductAttributesSchema.ExtractBatchNumber(item.AttributesJson);

                if (isPharmacy)
                {
                    var nonExpired = productBatches.Where(b => !b.ExpiryDate.HasValue || b.ExpiryDate.Value.Date > cairoToday).ToList();
                    if (!string.IsNullOrWhiteSpace(selectedBatchNumber))
                    {
                        var explicitBatch = productBatches.FirstOrDefault(b =>
                            string.Equals(b.BatchNumber, selectedBatchNumber, StringComparison.OrdinalIgnoreCase));
                        if (explicitBatch != null && explicitBatch.ExpiryDate.HasValue && explicitBatch.ExpiryDate.Value.Date <= cairoToday)
                        {
                            throw new BusinessRuleValidationException(
                                "MEDICINE_EXPIRED_SALE_BLOCKED",
                                $"تم حظر البيع: التشغيلة '{explicitBatch.BatchNumber}' للدواء '{prod?.Name}' منتهية الصلاحية ({explicitBatch.ExpiryDate.Value:yyyy-MM-dd}).");
                        }
                    }
                    else if (!nonExpired.Any())
                    {
                        throw new BusinessRuleValidationException(
                            "MEDICINE_EXPIRED_SALE_BLOCKED",
                            $"تم حظر البيع: جميع التشغيلات المتاحة للدواء '{prod?.Name}' منتهية الصلاحية.");
                    }

                    productBatches = nonExpired;
                }

                // Deduct requested qty from explicit batch first (if matched), then FEFO
                var remainingToDeduct = item.QuantitySold;
                string? consumedBatchNo = null;

                if (!string.IsNullOrWhiteSpace(selectedBatchNumber))
                {
                    var matching = productBatches.FirstOrDefault(b =>
                        string.Equals(b.BatchNumber, selectedBatchNumber, StringComparison.OrdinalIgnoreCase) && b.RemainingQuantity > 0);
                    if (matching != null)
                    {
                        var taken = matching.DeductUpTo(remainingToDeduct);
                        if (taken > 0)
                        {
                            consumedBatchNo ??= matching.BatchNumber;
                            remainingToDeduct -= taken;
                        }
                    }
                }

                foreach (var batch in productBatches)
                {
                    if (remainingToDeduct <= 0m) break;
                    if (batch.RemainingQuantity <= 0m) continue;
                    var taken = batch.DeductUpTo(remainingToDeduct);
                    if (taken > 0)
                    {
                        consumedBatchNo ??= batch.BatchNumber;
                        remainingToDeduct -= taken;
                    }
                }

                if (string.IsNullOrWhiteSpace(item.BatchNumber) && !string.IsNullOrWhiteSpace(consumedBatchNo))
                {
                    item.SetBatchNumber(consumedBatchNo);
                }
            }

            // 1. Duplicate line aggregation pipeline & Atomic stock deduction (Decisions 04 & 05)
            // DEC-11 Exemption: Prepared menu dishes (MenuDish) and non-stock services (Service) bypass inventory deduction.
            var stockDeductions = invoice.Items
                .Where(item => !products.TryGetValue(item.ProductId, out var prod) || (!prod.IsService && !ProductAttributesSchema.IsStockExempt(prod.AttributesJson)))
                .GroupBy(i => new { i.ProductId, i.ProductVariantId })
                .Select(g => new StockDeductionItem(g.Key.ProductId, g.Sum(x => x.QuantitySold), g.Key.ProductVariantId))
                .ToList();

            if (stockDeductions.Any())
            {
                await _inventoryService.DeductStockAtomicAsync(stockDeductions, cancellationToken);
            }

            // Release any RestaurantTable tied to this draft invoice (Sub-Phase 4.1)
            var linkedTables = await _context.RestaurantTables
                .Where(t => t.ActiveDraftId == invoice.Id)
                .ToListAsync(cancellationToken);
            foreach (var table in linkedTables)
            {
                table.Release();
            }

            // 2. Transition invoice state to Completed & freeze historical purchase cost
            var itemsWithoutCost = invoice.Items.Where(i => !i.UnitPurchaseCost.HasValue).ToList();
            if (itemsWithoutCost.Any())
            {
                foreach (var item in itemsWithoutCost)
                {
                    if (products.TryGetValue(item.ProductId, out var product))
                    {
                        item.SetUnitPurchaseCost(product.DefaultPurchasePrice);
                    }
                }
            }

            invoice.Complete(now, cashierUserId);

            // 3. Record initial payment tenders (if tendered at checkout)
            foreach (var payment in initialPayments)
            {
                invoice.AddPayment(payment.Amount, payment.PaymentMethod, cashierUserId, now);
            }

            // 4. Update customer outstanding balance if credit sale (RemainingAmount > 0) (superseding DEC-08)
            if (invoice.CustomerId.HasValue && invoice.RemainingAmount > 0)
            {
                var customer = invoice.Customer ?? await _context.Customers
                    .FirstOrDefaultAsync(c => c.Id == invoice.CustomerId.Value, cancellationToken);

                customer?.AdjustBalance(invoice.RemainingAmount);
            }

            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return new CompleteSaleResultDto(
                invoice.Id,
                invoice.InvoiceNumber,
                invoice.TotalAmount,
                invoice.PaidAmount,
                invoice.RemainingAmount,
                invoice.Status,
                invoice.PaymentStatus,
                invoice.CompletedAtUtc!.Value);
        }
        catch
        {
            await transaction.RollbackAsync(cancellationToken);
            throw;
        }
    }
}
