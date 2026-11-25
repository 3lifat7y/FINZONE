using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Attributes;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Barcodes.Common;
using PosSystem.Application.Features.Products.Common;
using PosSystem.Application.Features.Products.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Products.Commands.CreateProduct;

[RequireFeature(FeatureCodes.ProductStandard)]
[EnforceQuota(QuotaMetricCodes.ActiveProducts, 1)]
public record CreateProductCommand(
    string Name,
    int? CategoryId,
    int? SupplierId,
    decimal DefaultPurchasePrice,
    decimal SellingPrice,
    string? AttributesJson = null,
    string? ProductKind = null,
    string? ExternalBarcode = null,
    bool? AllowOpenPrice = null) : IRequest<ProductDto>;

public class CreateProductCommandValidator : AbstractValidator<CreateProductCommand>
{
    public CreateProductCommandValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Product name is required.")
            .MinimumLength(2).WithMessage("Product name must be at least 2 characters.")
            .MaximumLength(200).WithMessage("Product name cannot exceed 200 characters.");

        RuleFor(x => x.CategoryId)
            .GreaterThan(0).When(x => x.CategoryId.HasValue).WithMessage("Valid category ID is required.");

        RuleFor(x => x.SupplierId)
            .GreaterThan(0).When(x => x.SupplierId.HasValue).WithMessage("Valid supplier ID is required.");

        RuleFor(x => x.DefaultPurchasePrice)
            .GreaterThanOrEqualTo(0).WithMessage("Default purchase price cannot be negative.");

        RuleFor(x => x.SellingPrice)
            .GreaterThanOrEqualTo(0).WithMessage("Selling price cannot be negative.");

        RuleFor(x => x.AttributesJson)
            .MaximumLength(2048).WithMessage("Attributes JSON cannot exceed 2048 characters.");

        RuleFor(x => x.ProductKind)
            .Must(ProductAttributesSchema.IsValidProductKind)
            .When(x => !string.IsNullOrWhiteSpace(x.ProductKind))
            .WithMessage("Product kind must be one of: StockItem, MenuDish, Service.");

        RuleFor(x => x.ExternalBarcode)
            .Length(3, 50).When(x => !string.IsNullOrWhiteSpace(x.ExternalBarcode))
            .WithMessage("طول الباركود يجب أن يكون بين 3 و 50 حرفاً/رقماً.")
            .Matches(@"^[A-Za-z0-9\-._]+$").When(x => !string.IsNullOrWhiteSpace(x.ExternalBarcode))
            .WithMessage("الباركود يحتوي على رموز غير مدعومة. يسمح فقط بالأرقام والحروف والرموز القياسية.");
    }
}

public class CreateProductCommandHandler : IRequestHandler<CreateProductCommand, ProductDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IBarcodeService? _barcodeService;
    private readonly ICurrentUserService? _currentUserService;
    private readonly ITenantContext? _tenantContext;

    public CreateProductCommandHandler(
        IApplicationDbContext context,
        IBarcodeService? barcodeService = null,
        ICurrentUserService? currentUserService = null,
        ITenantContext? tenantContext = null)
    {
        _context = context;
        _barcodeService = barcodeService;
        _currentUserService = currentUserService;
        _tenantContext = tenantContext;
    }

    public async Task<ProductDto> Handle(CreateProductCommand request, CancellationToken cancellationToken)
    {
        Category? category = null;
        if (request.CategoryId.HasValue)
        {
            category = await _context.Categories
                .FirstOrDefaultAsync(c => c.Id == request.CategoryId.Value, cancellationToken);
            if (category == null)
            {
                throw new EntityNotFoundException(nameof(Category), request.CategoryId.Value);
            }
        }

        Supplier? supplier = null;
        if (request.SupplierId.HasValue)
        {
            supplier = await _context.Suppliers
                .FirstOrDefaultAsync(s => s.Id == request.SupplierId.Value, cancellationToken);
            if (supplier == null)
            {
                throw new EntityNotFoundException(nameof(Supplier), request.SupplierId.Value);
            }
        }

        var trimmedName = request.Name.Trim();
        var exists = await _context.Products
            .AnyAsync(p => p.Name.ToLower() == trimmedName.ToLower(), cancellationToken);
        if (exists)
        {
            throw new BusinessRuleValidationException("PRODUCT_NAME_ALREADY_EXISTS", $"Product '{trimmedName}' already exists.");
        }

        var industryCode = await _context.TenantIndustryProfiles
            .AsNoTracking()
            .OrderByDescending(p => p.UpdatedAtUtc)
            .Select(p => p.IndustryCode)
            .FirstOrDefaultAsync(cancellationToken);

        var normalizedAttributesJson = ProductAttributesSchema.ValidateAndNormalize(
            request.AttributesJson,
            industryCode,
            request.ProductKind,
            request.AllowOpenPrice);

        var resolvedKind = ProductAttributesSchema.ExtractProductKind(normalizedAttributesJson);
        var allowOpenPrice = ProductAttributesSchema.ExtractAllowOpenPrice(normalizedAttributesJson);
        var isService = resolvedKind == ProductAttributesSchema.ProductKindService;
        var hasExternalBarcode = !string.IsNullOrWhiteSpace(request.ExternalBarcode);

        if (hasExternalBarcode && !ProductAttributesSchema.AllowsExternalBarcodeAtCreation(industryCode, resolvedKind))
        {
            throw new BusinessRuleValidationException(
                "EXTERNAL_BARCODE_NOT_ALLOWED_FOR_NON_STOCK",
                "لا يمكن ربط باركود تجاري لوجبة منيو أو خدمة غير مخزنية.");
        }

        var product = new Product(
            trimmedName,
            request.CategoryId,
            request.SupplierId,
            request.DefaultPurchasePrice,
            request.SellingPrice,
            normalizedAttributesJson,
            isService);

        string? assignedBarcode = null;
        string? assignedBarcodeFormat = null;
        string? assignedBarcodeSource = null;

        if (hasExternalBarcode)
        {
            if (_tenantContext == null || !_tenantContext.IsResolved || !_tenantContext.TenantId.HasValue || _barcodeService == null)
            {
                throw new InvalidOperationException("Cannot register external barcode: tenant or barcode service context is unavailable.");
            }

            await using var transaction = await _context.BeginTransactionAsync(cancellationToken);
            try
            {
                _context.Products.Add(product);
                await _context.SaveChangesAsync(cancellationToken);

                var barcodeDto = await ManualBarcodeRegistrar.RegisterOrReplaceAsync(
                    _context,
                    _barcodeService,
                    _tenantContext.TenantId.Value,
                    _currentUserService?.UserId ?? 1,
                    product,
                    request.ExternalBarcode!,
                    replacementReason: null,
                    cancellationToken);

                await transaction.CommitAsync(cancellationToken);

                assignedBarcode = barcodeDto.BarcodeNumber;
                assignedBarcodeFormat = barcodeDto.BarcodeFormat;
                assignedBarcodeSource = barcodeDto.BarcodeSource;
            }
            catch
            {
                await transaction.RollbackAsync(cancellationToken);
                throw;
            }
        }
        else
        {
            // Isolated product creation (DEC-11 / DEC-03): no auto-inventory, no auto-barcode.
            _context.Products.Add(product);
            await _context.SaveChangesAsync(cancellationToken);
        }

        return new ProductDto(
            product.Id,
            product.Name,
            product.CategoryId,
            category?.Name,
            product.SupplierId,
            supplier?.Name,
            product.DefaultPurchasePrice,
            product.SellingPrice,
            assignedBarcode,
            product.CreatedAtUtc,
            product.LastModifiedAtUtc,
            assignedBarcodeFormat,
            assignedBarcodeSource,
            product.AttributesJson,
            resolvedKind,
            allowOpenPrice);
    }
}
