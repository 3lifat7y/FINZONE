using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Attributes;
using PosSystem.Application.Common.Interfaces;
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
    decimal SellingPrice) : IRequest<ProductDto>;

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
    }
}

public class CreateProductCommandHandler : IRequestHandler<CreateProductCommand, ProductDto>
{
    private readonly IApplicationDbContext _context;

    public CreateProductCommandHandler(IApplicationDbContext context)
    {
        _context = context;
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

        // Isolated product creation: strictly commercial attributes & pricing.
        // Invariant: Does NOT create inventory item, does NOT generate barcode.
        var product = new Product(
            trimmedName,
            request.CategoryId,
            request.SupplierId,
            request.DefaultPurchasePrice,
            request.SellingPrice);

        _context.Products.Add(product);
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
            null,
            product.CreatedAtUtc,
            product.LastModifiedAtUtc);
    }
}
