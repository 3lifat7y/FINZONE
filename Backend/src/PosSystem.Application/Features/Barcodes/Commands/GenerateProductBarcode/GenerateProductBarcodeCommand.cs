using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Barcodes.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Barcodes.Commands.GenerateProductBarcode;

public record GenerateProductBarcodeCommand(
    int ProductId,
    bool ConfirmReplacement = false,
    string? ReplacementReason = null) : IRequest<BarcodeDto>;

public class GenerateProductBarcodeCommandValidator : AbstractValidator<GenerateProductBarcodeCommand>
{
    public GenerateProductBarcodeCommandValidator()
    {
        RuleFor(x => x.ProductId)
            .GreaterThan(0).WithMessage("Valid product ID is required.");

        RuleFor(x => x.ReplacementReason)
            .MaximumLength(250).WithMessage("Replacement reason cannot exceed 250 characters.");
    }
}

public class GenerateProductBarcodeCommandHandler : IRequestHandler<GenerateProductBarcodeCommand, BarcodeDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IBarcodeService _barcodeService;
    private readonly IBarcodeSequenceGenerator _sequenceGenerator;
    private readonly ICurrentUserService _currentUserService;
    private readonly ITenantContext _tenantContext;

    public GenerateProductBarcodeCommandHandler(
        IApplicationDbContext context,
        IBarcodeService barcodeService,
        IBarcodeSequenceGenerator sequenceGenerator,
        ICurrentUserService currentUserService,
        ITenantContext tenantContext)
    {
        _context = context;
        _barcodeService = barcodeService;
        _sequenceGenerator = sequenceGenerator;
        _currentUserService = currentUserService;
        _tenantContext = tenantContext;
    }

    public async Task<BarcodeDto> Handle(GenerateProductBarcodeCommand request, CancellationToken cancellationToken)
    {
        if (!_tenantContext.IsResolved || !_tenantContext.TenantId.HasValue)
        {
            throw new InvalidOperationException("Tenant context is unresolved or missing.");
        }
        var tenantId = _tenantContext.TenantId.Value;

        var currentUserId = _currentUserService.UserId ?? 1;

        var product = await _context.Products
            .Include(p => p.Barcode)
            .FirstOrDefaultAsync(p => p.Id == request.ProductId, cancellationToken);

        if (product == null)
        {
            throw new EntityNotFoundException(nameof(Product), request.ProductId);
        }

        // Case 1: Product already has active barcode and replacement was NOT confirmed
        if (product.Barcode != null && !request.ConfirmReplacement)
        {
            var existingNumber = product.Barcode.BarcodeNumber;
            var existingImage = _barcodeService.GenerateBarcodeImagePngBase64(existingNumber, product.Barcode.BarcodeFormat);

            return new BarcodeDto(
                product.Id,
                existingNumber,
                product.Barcode.BarcodeFormat,
                existingImage,
                IsNewlyAssigned: false,
                BarcodeSource: product.Barcode.Source);
        }

        // Case 2: Explicit replacement of existing active barcode (ConfirmReplacement = true)
        if (product.Barcode != null && request.ConfirmReplacement)
        {
            var oldBarcodeNumber = product.Barcode.BarcodeNumber;

            // 1. Move old reservation to 'Historical'
            var oldReservation = await _context.BarcodeReservations
                .FirstOrDefaultAsync(r => r.TenantId == tenantId && r.BarcodeNumber == oldBarcodeNumber, cancellationToken);
            oldReservation?.MarkAsHistorical();

            // 2. Generate new sequential number, ensuring not assigned to another active product
            string nextBarcodeNumber;
            BarcodeReservation? existingRes;
            while (true)
            {
                nextBarcodeNumber = await _sequenceGenerator.GetNextBarcodeNumberAsync(cancellationToken);

                var activeBarcode = await _context.Barcodes
                    .IgnoreQueryFilters()
                    .Include(b => b.Product)
                    .FirstOrDefaultAsync(b => b.TenantId == tenantId && b.BarcodeNumber == nextBarcodeNumber, cancellationToken);

                if (activeBarcode?.Product != null && !activeBarcode.Product.IsDeleted)
                {
                    continue;
                }

                existingRes = await _context.BarcodeReservations
                    .IgnoreQueryFilters()
                    .Include(r => r.Product)
                    .FirstOrDefaultAsync(r => r.TenantId == tenantId && r.BarcodeNumber == nextBarcodeNumber, cancellationToken);

                if (existingRes?.Product != null && !existingRes.Product.IsDeleted)
                {
                    continue;
                }

                if (activeBarcode != null)
                {
                    _context.Barcodes.Remove(activeBarcode);
                }

                break;
            }

            // 3. Register or reassign into BarcodeReservations
            if (existingRes != null)
            {
                existingRes.ReassignToProduct(product.Id, currentUserId);
            }
            else
            {
                var newReservation = new BarcodeReservation(
                    nextBarcodeNumber,
                    product.Id,
                    currentUserId,
                    BarcodeReservation.StatusActive);
                _context.BarcodeReservations.Add(newReservation);
            }

            // 4. Record into BarcodeHistories
            var history = new BarcodeHistory(
                product.Id,
                oldBarcodeNumber,
                nextBarcodeNumber,
                currentUserId,
                request.ReplacementReason);
            _context.BarcodeHistories.Add(history);

            // 5. Update active barcode
            product.Barcode.UpdateBarcodeNumber(
                nextBarcodeNumber,
                Barcode.FormatCode128,
                Barcode.SourceGenerated,
                DateTime.UtcNow);

            try
            {
                await _context.SaveChangesAsync(cancellationToken);
            }
            catch (Exception ex) when (ex is DbUpdateException or ArgumentException)
            {
                throw new BusinessRuleValidationException(
                    "BARCODE_CONFLICT_ASSIGNED_TO_ANOTHER_PRODUCT",
                    $"تعذر إنشاء الباركود: الرمز '{nextBarcodeNumber}' مسجل بالفعل لمنتج آخر.");
            }

            var newImage = _barcodeService.GenerateBarcodeImagePngBase64(nextBarcodeNumber, Barcode.FormatCode128);
            return new BarcodeDto(
                product.Id,
                nextBarcodeNumber,
                product.Barcode.BarcodeFormat,
                newImage,
                IsNewlyAssigned: true,
                BarcodeSource: Barcode.SourceGenerated);
        }

        // Case 3: Initial barcode generation for product
        {
            string nextBarcodeNumber;
            BarcodeReservation? existingRes;
            while (true)
            {
                nextBarcodeNumber = await _sequenceGenerator.GetNextBarcodeNumberAsync(cancellationToken);

                var activeBarcode = await _context.Barcodes
                    .IgnoreQueryFilters()
                    .Include(b => b.Product)
                    .FirstOrDefaultAsync(b => b.TenantId == tenantId && b.BarcodeNumber == nextBarcodeNumber, cancellationToken);

                if (activeBarcode?.Product != null && !activeBarcode.Product.IsDeleted)
                {
                    continue;
                }

                existingRes = await _context.BarcodeReservations
                    .IgnoreQueryFilters()
                    .Include(r => r.Product)
                    .FirstOrDefaultAsync(r => r.TenantId == tenantId && r.BarcodeNumber == nextBarcodeNumber, cancellationToken);

                if (existingRes?.Product != null && !existingRes.Product.IsDeleted)
                {
                    continue;
                }

                if (activeBarcode != null)
                {
                    _context.Barcodes.Remove(activeBarcode);
                }

                break;
            }

            // 1. Register or reassign in unified BarcodeReservations
            if (existingRes != null)
            {
                existingRes.ReassignToProduct(product.Id, currentUserId);
            }
            else
            {
                var reservation = new BarcodeReservation(
                    nextBarcodeNumber,
                    product.Id,
                    currentUserId,
                    BarcodeReservation.StatusActive);
                _context.BarcodeReservations.Add(reservation);
            }

            // 2. Create active barcode record (1-to-1 with Product)
            var barcode = new Barcode(product.Id, nextBarcodeNumber, Barcode.FormatCode128, Barcode.SourceGenerated);
            _context.Barcodes.Add(barcode);

            try
            {
                await _context.SaveChangesAsync(cancellationToken);
            }
            catch (Exception ex) when (ex is DbUpdateException or ArgumentException)
            {
                throw new BusinessRuleValidationException(
                    "BARCODE_CONFLICT_ASSIGNED_TO_ANOTHER_PRODUCT",
                    $"تعذر إنشاء الباركود: الرمز '{nextBarcodeNumber}' مسجل بالفعل لمنتج آخر.");
            }

            var barcodeImage = _barcodeService.GenerateBarcodeImagePngBase64(nextBarcodeNumber, Barcode.FormatCode128);
            return new BarcodeDto(
                product.Id,
                nextBarcodeNumber,
                barcode.BarcodeFormat,
                barcodeImage,
                IsNewlyAssigned: true,
                BarcodeSource: Barcode.SourceGenerated);
        }
    }
}
