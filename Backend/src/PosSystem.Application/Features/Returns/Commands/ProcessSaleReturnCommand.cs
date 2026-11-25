using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Products.Common;
using PosSystem.Application.Features.Returns.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Returns.Commands;

public record ProcessSaleReturnCommand(
    int SalesInvoiceId,
    string RefundPaymentMethod,
    string? Reason,
    List<ProcessReturnItemInput> Items,
    bool? ManagerOverride = null) : IRequest<SaleReturnResultDto>;

public class ProcessSaleReturnCommandValidator : AbstractValidator<ProcessSaleReturnCommand>
{
    public ProcessSaleReturnCommandValidator()
    {
        RuleFor(x => x.SalesInvoiceId)
            .GreaterThan(0)
            .WithMessage("Valid sales invoice ID is required.");

        RuleFor(x => x.RefundPaymentMethod)
            .NotEmpty().WithMessage("Refund payment method is required.")
            .Must(m => PaymentMethod.All.Contains(m))
            .WithMessage("Supported refund payment methods: Cash, ElectronicWallet.");

        RuleFor(x => x.Items)
            .NotNull().WithMessage("Return items list is required.")
            .Must(items => items != null && items.Any())
            .WithMessage("At least one return item must be provided.");

        When(x => x.Items != null && x.Items.Any(), () =>
        {
            RuleForEach(x => x.Items).ChildRules(item =>
            {
                item.RuleFor(i => i.SalesInvoiceItemId)
                    .GreaterThan(0)
                    .WithMessage("Valid sales invoice item ID is required.");

                item.RuleFor(i => i.QuantityReturned)
                    .GreaterThan(0m)
                    .WithMessage("Quantity returned must be greater than zero.");
            });
        });
    }
}

public class ProcessSaleReturnCommandHandler : IRequestHandler<ProcessSaleReturnCommand, SaleReturnResultDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IInventoryService _inventoryService;
    private readonly IReturnInvoiceNumberGenerator _returnNumberGenerator;
    private readonly ICurrentUserService _currentUserService;

    public ProcessSaleReturnCommandHandler(
        IApplicationDbContext context,
        IInventoryService inventoryService,
        IReturnInvoiceNumberGenerator returnNumberGenerator,
        ICurrentUserService currentUserService)
    {
        _context = context;
        _inventoryService = inventoryService;
        _returnNumberGenerator = returnNumberGenerator;
        _currentUserService = currentUserService;
    }

    public async Task<SaleReturnResultDto> Handle(ProcessSaleReturnCommand request, CancellationToken cancellationToken)
    {
        await using var transaction = await _context.BeginTransactionAsync(cancellationToken);
        try
        {
            var invoice = await _context.SalesInvoices
                .Include(i => i.Items)
                .Include(i => i.Customer)
                .FirstOrDefaultAsync(i => i.Id == request.SalesInvoiceId && !i.IsDeleted, cancellationToken);

            if (invoice == null)
            {
                throw new EntityNotFoundException(nameof(SalesInvoice), request.SalesInvoiceId);
            }

            if (invoice.Status != SalesInvoiceStatus.Completed)
            {
                throw new BusinessRuleValidationException("INVOICE_NOT_COMPLETED", "Cannot return items from a sales invoice that is not completed.");
            }

            // Retrieve previously returned quantities for this invoice's items
            var previousReturns = await _context.ReturnItems
                .Where(ri => ri.Return!.SalesInvoiceId == invoice.Id)
                .GroupBy(ri => ri.SalesInvoiceItemId)
                .Select(g => new
                {
                    SalesInvoiceItemId = g.Key,
                    TotalReturned = g.Sum(x => x.QuantityReturned)
                })
                .ToDictionaryAsync(x => x.SalesInvoiceItemId, x => x.TotalReturned, cancellationToken);

            var invoiceItemsMap = invoice.Items.ToDictionary(i => i.Id);

            // Load products & serial units for industry-specific return policies
            var productIds = invoice.Items.Select(i => i.ProductId).Distinct().ToList();
            var productsMap = await _context.Products
                .AsNoTracking()
                .Where(p => productIds.Contains(p.Id))
                .ToDictionaryAsync(p => p.Id, cancellationToken);

            // Group requested items in case client sent duplicate line entries
            var requestedAggregated = request.Items
                .GroupBy(i => new { i.SalesInvoiceItemId, Serial = i.SerialNumber?.Trim().ToUpperInvariant(), i.Disposition })
                .Select(g => new
                {
                    SalesInvoiceItemId = g.Key.SalesInvoiceItemId,
                    SerialNumber = g.Key.Serial,
                    Disposition = g.Key.Disposition,
                    QuantityReturned = g.Sum(x => x.QuantityReturned)
                })
                .ToList();

            // Also verify cumulative per SalesInvoiceItemId doesn't exceed eligibleQty
            foreach (var itemGroup in requestedAggregated.GroupBy(x => x.SalesInvoiceItemId))
            {
                if (!invoiceItemsMap.TryGetValue(itemGroup.Key, out var originalItem))
                {
                    throw new BusinessRuleValidationException(
                        "INVALID_INVOICE_ITEM",
                        $"Invoice item with ID {itemGroup.Key} does not belong to invoice {invoice.InvoiceNumber}.");
                }

                var alreadyReturned = previousReturns.TryGetValue(itemGroup.Key, out var returnedCount) ? returnedCount : 0m;
                var eligibleQty = originalItem.QuantitySold - alreadyReturned;
                var totalRequestedForItem = itemGroup.Sum(x => x.QuantityReturned);

                if (totalRequestedForItem > eligibleQty)
                {
                    throw new BusinessRuleValidationException(
                        "OVER_RETURN_PREVENTED",
                        $"Return quantity ({totalRequestedForItem}) exceeds eligible return quantity ({eligibleQty}) for product '{originalItem.ProductNameSnapshot}'.");
                }
            }

            var returnNumber = await _returnNumberGenerator.GenerateReturnNumberAsync(cancellationToken);
            var cashierUserId = _currentUserService.UserId ?? 1;
            var currentRole = _currentUserService.Role;
            var isManager = string.Equals(currentRole, StoreRoles.TenantOwner, StringComparison.OrdinalIgnoreCase) ||
                            string.Equals(currentRole, Roles.Admin, StringComparison.OrdinalIgnoreCase);
            var now = DateTime.UtcNow;

            var returnEntity = new Return(
                returnNumber,
                invoice.Id,
                cashierUserId,
                now,
                request.RefundPaymentMethod,
                request.Reason);

            var restoredUnitsCount = 0;

            foreach (var req in requestedAggregated)
            {
                var originalItem = invoiceItemsMap[req.SalesInvoiceItemId];
                productsMap.TryGetValue(originalItem.ProductId, out var prod);
                var prodAttrs = prod?.AttributesJson;

                // 1. Restaurant policy (Sub-Phase 4.1): Prepared dishes become Waste and never restore sellable stock
                var isMenuDish = ProductAttributesSchema.ExtractProductKind(prodAttrs ?? originalItem.AttributesJson) == ProductAttributesSchema.ProductKindMenuDish;
                var isService = prod?.IsService == true || ProductAttributesSchema.ExtractProductKind(prodAttrs ?? originalItem.AttributesJson) == ProductAttributesSchema.ProductKindService;

                // 2. Pharmacy policy (Sub-Phase 4.4): Cold-chain / injection items require Admin/TenantOwner approval
                var isColdChain = ProductAttributesSchema.IsColdChainOrInjection(prodAttrs);
                if (isColdChain && (!isManager || request.ManagerOverride != true))
                {
                    throw new BusinessRuleValidationException(
                        "COLD_CHAIN_MANAGER_REQUIRED",
                        $"الصنف الدوائي '{originalItem.ProductNameSnapshot}' يخضع لسلسلة التبريد/الحقن ولا يُسمح بإرجاعه تلقائياً إلا بموافقة المدير.");
                }

                // 3. Electronics policy (Sub-Phase 4.5): Serial verification & intact vs defective state
                var (origAttrSerial, origAttrImei) = ProductAttributesSchema.ExtractSerialOrImei(originalItem.AttributesJson);
                var expectedSerial = originalItem.SerialNumber ?? origAttrSerial ?? origAttrImei;
                var requiresSerial = ProductAttributesSchema.RequiresSerial(prodAttrs) || !string.IsNullOrWhiteSpace(expectedSerial);

                string? resolvedSerial = req.SerialNumber;
                if (requiresSerial)
                {
                    if (string.IsNullOrWhiteSpace(resolvedSerial))
                    {
                        throw new BusinessRuleValidationException(
                            "SERIAL_RETURN_REQUIRED",
                            $"يرجى مسح وإدخال رقم السيريال للجهاز '{originalItem.ProductNameSnapshot}' قبل إتمام الإرجاع.");
                    }

                    if (!string.IsNullOrWhiteSpace(expectedSerial) &&
                        !string.Equals(resolvedSerial, expectedSerial, StringComparison.OrdinalIgnoreCase))
                    {
                        throw new BusinessRuleValidationException(
                            "SERIAL_RETURN_MISMATCH",
                            $"رقم السيريال المدخل '{resolvedSerial}' غير مطابق للسيريال المباع في الفاتورة ('{expectedSerial}').");
                    }
                }

                var disposition = ReturnDisposition.Restock;
                var restock = true;

                if (isMenuDish)
                {
                    disposition = ReturnDisposition.Waste;
                    restock = false;
                }
                else if (isService)
                {
                    disposition = ReturnDisposition.Restock;
                    restock = false;
                }
                else if (!string.IsNullOrWhiteSpace(req.Disposition) && ReturnDisposition.All.Contains(req.Disposition.Trim()))
                {
                    disposition = req.Disposition.Trim();
                    restock = disposition == ReturnDisposition.Restock || disposition == ReturnDisposition.Exchange;
                }

                if (!string.IsNullOrWhiteSpace(resolvedSerial))
                {
                    var serialUnit = await _context.InventorySerialUnits
                        .FirstOrDefaultAsync(u => u.SerialNumber == resolvedSerial, cancellationToken);
                    if (serialUnit != null)
                    {
                        var targetSerialStatus = disposition == ReturnDisposition.Defective
                            ? SerialUnitStatus.Defective
                            : SerialUnitStatus.InStock;
                        serialUnit.MarkReturned(targetSerialStatus, request.Reason);
                    }
                }

                returnEntity.AddItem(
                    originalItem.Id,
                    originalItem.ProductId,
                    originalItem.ProductNameSnapshot,
                    req.QuantityReturned,
                    originalItem.SellingPricePerUnit,
                    originalItem.ProductVariantId,
                    resolvedSerial,
                    disposition,
                    restock);

                if (restock)
                {
                    // Restore physical stock (variant-aware for Fashion Sub-Phase 4.3)
                    await _inventoryService.InitializeOrIncrementStockAsync(
                        originalItem.ProductId,
                        req.QuantityReturned,
                        originalItem.ProductVariantId,
                        cancellationToken);
                    restoredUnitsCount++;

                    // Restore batch balance if batch-tracked (Sub-Phases 4.2 & 4.4)
                    if (!string.IsNullOrWhiteSpace(originalItem.BatchNumber))
                    {
                        var batch = await _context.InventoryBatches
                            .FirstOrDefaultAsync(b =>
                                b.ProductId == originalItem.ProductId &&
                                b.BatchNumber == originalItem.BatchNumber, cancellationToken);
                        batch?.Restore(req.QuantityReturned);
                    }
                }
            }

            var totalReturnValue = returnEntity.TotalRefundAmount;
            decimal balanceReduction = 0m;
            decimal cashRefund = 0m;

            if (invoice.RemainingAmount > 0)
            {
                balanceReduction = Math.Min(invoice.RemainingAmount, totalReturnValue);
                invoice.ApplyReturnRefund(balanceReduction);
                cashRefund = totalReturnValue - balanceReduction;
            }
            else
            {
                cashRefund = totalReturnValue;
            }

            // Automatically reduce customer's debt by the unpaid portion of the returned amount (superseding DEC-08)
            if (invoice.CustomerId.HasValue && balanceReduction > 0)
            {
                var customer = invoice.Customer ?? await _context.Customers
                    .FirstOrDefaultAsync(c => c.Id == invoice.CustomerId.Value, cancellationToken);
                customer?.AdjustBalance(-balanceReduction);
            }

            _context.Returns.Add(returnEntity);
            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return new SaleReturnResultDto(
                returnEntity.Id,
                returnEntity.ReturnNumber,
                invoice.Id,
                invoice.InvoiceNumber,
                returnEntity.TotalRefundAmount,
                cashRefund,
                balanceReduction,
                returnEntity.RefundPaymentMethod,
                returnEntity.ReturnDateUtc,
                returnEntity.Items.Count,
                returnEntity.Reason);
        }
        catch
        {
            await transaction.RollbackAsync(cancellationToken);
            throw;
        }
    }
}
