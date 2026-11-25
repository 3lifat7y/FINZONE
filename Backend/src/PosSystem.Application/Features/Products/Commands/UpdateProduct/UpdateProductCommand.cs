using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Products.Common;
using PosSystem.Application.Features.Products.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Products.Commands.UpdateProduct;

public record UpdateProductCommand(
    int Id,
    string Name,
    int? CategoryId,
    int? SupplierId,
    decimal DefaultPurchasePrice,
    decimal SellingPrice,
    string? AttributesJson = null,
    string? ProductKind = null,
    bool? AllowOpenPrice = null) : IRequest<ProductDto>;

public class UpdateProductCommandValidator : AbstractValidator<UpdateProductCommand>
{
    public UpdateProductCommandValidator()
    {
        RuleFor(x => x.Id)
            .GreaterThan(0).WithMessage("Valid product ID is required.");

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
    }
}

public class UpdateProductCommandHandler : IRequestHandler<UpdateProductCommand, ProductDto>
{
    private readonly IApplicationDbContext _context;

    public UpdateProductCommandHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<ProductDto> Handle(UpdateProductCommand request, CancellationToken cancellationToken)
    {
        var product = await _context.Products
            .Include(p => p.Barcode)
            .FirstOrDefaultAsync(p => p.Id == request.Id, cancellationToken);

        if (product == null)
        {
            throw new EntityNotFoundException(nameof(Product), request.Id);
        }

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
            .AnyAsync(p => p.Id != request.Id && p.Name.ToLower() == trimmedName.ToLower(), cancellationToken);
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

        var isService = ProductAttributesSchema.ExtractProductKind(normalizedAttributesJson) == ProductAttributesSchema.ProductKindService;

        product.UpdateDetails(
            trimmedName,
            request.CategoryId,
            request.SupplierId,
            request.DefaultPurchasePrice,
            request.SellingPrice,
            normalizedAttributesJson,
            isService);

        await _context.SaveChangesAsync(cancellationToken);

        return new ProductDto(
            product.Id,
            product.Name,
            product.CategoryId,
            category?.Name,
            product.SupplierId,
            supplier?.Name,
            product.DefaultPurchasePrice,
            product.SellingPrice,
            product.Barcode?.BarcodeNumber,
            product.CreatedAtUtc,
            product.LastModifiedAtUtc,
            product.Barcode?.BarcodeFormat,
            product.Barcode?.Source,
            product.AttributesJson,
            ProductAttributesSchema.ExtractProductKind(product.AttributesJson),
            ProductAttributesSchema.ExtractAllowOpenPrice(product.AttributesJson));
    }
}
