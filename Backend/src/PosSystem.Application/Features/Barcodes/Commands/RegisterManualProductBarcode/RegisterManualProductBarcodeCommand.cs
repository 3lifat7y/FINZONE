using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Barcodes.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Barcodes.Commands.RegisterManualProductBarcode;

public record RegisterManualProductBarcodeCommand(
    int ProductId,
    string BarcodeNumber,
    string? ReplacementReason = null) : IRequest<BarcodeDto>;

public class RegisterManualProductBarcodeCommandValidator : AbstractValidator<RegisterManualProductBarcodeCommand>
{
    public RegisterManualProductBarcodeCommandValidator()
    {
        RuleFor(x => x.ProductId)
            .GreaterThan(0).WithMessage("معرّف المنتج المطلوب غير صالح.");

        RuleFor(x => x.BarcodeNumber)
            .NotEmpty().WithMessage("يرجى إدخال أو مسح رقم الباركود.")
            .Must(code => !string.IsNullOrWhiteSpace(code)).WithMessage("رقم الباركود لا يمكن أن يحتوي على مسافات فقط.")
            .Length(3, 50).WithMessage("طول الباركود يجب أن يكون بين 3 و 50 حرفاً/رقماً.")
            .Matches(@"^[A-Za-z0-9\-._]+$").WithMessage("الباركود يحتوي على رموز غير مدعومة. يسمح فقط بالأرقام والحروف والرموز القياسية.");

        RuleFor(x => x.ReplacementReason)
            .MaximumLength(250).WithMessage("سبب الاستبدال لا يمكن أن يتجاوز 250 حرفاً.");
    }
}

public class RegisterManualProductBarcodeCommandHandler : IRequestHandler<RegisterManualProductBarcodeCommand, BarcodeDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IBarcodeService _barcodeService;
    private readonly ICurrentUserService _currentUserService;
    private readonly ITenantContext _tenantContext;

    public RegisterManualProductBarcodeCommandHandler(
        IApplicationDbContext context,
        IBarcodeService barcodeService,
        ICurrentUserService currentUserService,
        ITenantContext tenantContext)
    {
        _context = context;
        _barcodeService = barcodeService;
        _currentUserService = currentUserService;
        _tenantContext = tenantContext;
    }

    public async Task<BarcodeDto> Handle(RegisterManualProductBarcodeCommand request, CancellationToken cancellationToken)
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

        // Strictly preserve leading zeros and exact casing/digits
        var scannedCode = request.BarcodeNumber.Trim();

        // 1. Validate if already assigned to this exact product
        if (product.Barcode != null && string.Equals(product.Barcode.BarcodeNumber, scannedCode, StringComparison.OrdinalIgnoreCase))
        {
            throw new BusinessRuleValidationException(
                "BARCODE_ALREADY_ASSIGNED_TO_THIS_PRODUCT",
                $"هذا الباركود '{scannedCode}' مسجل بالفعل لهذا المنتج الحالي.");
        }

        // 2. Validate if active on another product
        var existingActive = await _context.Barcodes
            .IgnoreQueryFilters()
            .Include(b => b.Product)
            .FirstOrDefaultAsync(b => b.TenantId == tenantId && b.BarcodeNumber == scannedCode, cancellationToken);

        if (existingActive != null)
        {
            if (existingActive.Product != null && !existingActive.Product.IsDeleted)
            {
                if (existingActive.ProductId != product.Id)
                {
                    var conflictName = existingActive.Product.Name;
                    throw new BusinessRuleValidationException(
                        "BARCODE_CONFLICT_ASSIGNED_TO_ANOTHER_PRODUCT",
                        $"تعذر تسجيل الباركود: الرمز '{scannedCode}' مسجل بالفعل لمنتج آخر: '{conflictName}' (معرّف #{existingActive.ProductId}).");
                }
            }
            else
            {
                // Belongs exclusively to a deleted product -> remove stale barcode record
                _context.Barcodes.Remove(existingActive);
            }
        }

        // 3. Validate against reservations table
        var existingReservation = await _context.BarcodeReservations
            .IgnoreQueryFilters()
            .Include(r => r.Product)
            .FirstOrDefaultAsync(r => r.TenantId == tenantId && r.BarcodeNumber == scannedCode, cancellationToken);

        if (existingReservation != null)
        {
            if (existingReservation.Product != null && !existingReservation.Product.IsDeleted)
            {
                if (existingReservation.ProductId != product.Id)
                {
                    var conflictName = existingReservation.Product.Name;
                    var statusDesc = existingReservation.Status == BarcodeReservation.StatusHistorical ? "ضمن الأرشيف التاريخي لـ" : "مخصص لـ";
                    throw new BusinessRuleValidationException(
                        "BARCODE_CONFLICT_RESERVED_FOR_ANOTHER_PRODUCT",
                        $"تعذر تسجيل الباركود: الرمز '{scannedCode}' محجوز مسبقاً {statusDesc} المنتج '{conflictName}' ولا يمكن إعادة استخدامه.");
                }
                else if (existingReservation.Status == BarcodeReservation.StatusHistorical)
                {
                    throw new BusinessRuleValidationException(
                        "BARCODE_CONFLICT_HISTORICAL",
                        $"الرمز '{scannedCode}' تم استخدامه وأرشفته مسبقاً لهذا المنتج، ولا يمكن إعادة استخدامه وفقاً لقواعد حماية نزاهة الباركود.");
                }
            }
        }

        // 4. Auto-detect barcode format (symbology)
        var symbology = _barcodeService.DetectSymbology(scannedCode);

        // 5. If product already has an active barcode, archive it into history and mark reservation historical
        if (product.Barcode != null)
        {
            var oldBarcodeNumber = product.Barcode.BarcodeNumber;

            // Move old reservation to Historical
            var oldReservation = await _context.BarcodeReservations
                .FirstOrDefaultAsync(r => r.TenantId == tenantId && r.BarcodeNumber == oldBarcodeNumber, cancellationToken);
            oldReservation?.MarkAsHistorical();

            // Record in BarcodeHistories
            var history = new BarcodeHistory(
                product.Id,
                oldBarcodeNumber,
                scannedCode,
                currentUserId,
                request.ReplacementReason ?? "تسجيل واستبدال بباركود مصنعي يدوي");
            _context.BarcodeHistories.Add(history);

            // Reassign or create reservation
            if (existingReservation != null)
            {
                existingReservation.ReassignToProduct(product.Id, currentUserId);
            }
            else
            {
                var newReservation = new BarcodeReservation(
                    scannedCode,
                    product.Id,
                    currentUserId,
                    BarcodeReservation.StatusActive);
                _context.BarcodeReservations.Add(newReservation);
            }

            // Update active barcode entity
            product.Barcode.UpdateBarcodeNumber(
                scannedCode,
                symbology,
                Barcode.SourceManual,
                DateTime.UtcNow);

            try
            {
                await _context.SaveChangesAsync(cancellationToken);
            }
            catch (Exception ex) when (ex is DbUpdateException or ArgumentException)
            {
                throw new BusinessRuleValidationException(
                    "BARCODE_CONFLICT_ASSIGNED_TO_ANOTHER_PRODUCT",
                    $"تعذر تسجيل الباركود: الرمز '{scannedCode}' مسجل بالفعل لمنتج آخر.");
            }

            var imageBase64 = _barcodeService.GenerateBarcodeImagePngBase64(scannedCode, symbology);
            return new BarcodeDto(
                product.Id,
                scannedCode,
                symbology,
                imageBase64,
                IsNewlyAssigned: true,
                BarcodeSource: Barcode.SourceManual);
        }
        else
        {
            // Initial barcode registration for product
            if (existingReservation != null)
            {
                existingReservation.ReassignToProduct(product.Id, currentUserId);
            }
            else
            {
                var reservation = new BarcodeReservation(
                    scannedCode,
                    product.Id,
                    currentUserId,
                    BarcodeReservation.StatusActive);
                _context.BarcodeReservations.Add(reservation);
            }

            var barcode = new Barcode(product.Id, scannedCode, symbology, Barcode.SourceManual);
            _context.Barcodes.Add(barcode);

            try
            {
                await _context.SaveChangesAsync(cancellationToken);
            }
            catch (Exception ex) when (ex is DbUpdateException or ArgumentException)
            {
                throw new BusinessRuleValidationException(
                    "BARCODE_CONFLICT_ASSIGNED_TO_ANOTHER_PRODUCT",
                    $"تعذر تسجيل الباركود: الرمز '{scannedCode}' مسجل بالفعل لمنتج آخر.");
            }

            var imageBase64 = _barcodeService.GenerateBarcodeImagePngBase64(scannedCode, symbology);
            return new BarcodeDto(
                product.Id,
                scannedCode,
                symbology,
                imageBase64,
                IsNewlyAssigned: true,
                BarcodeSource: Barcode.SourceManual);
        }
    }
}
