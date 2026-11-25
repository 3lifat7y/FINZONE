using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Barcodes.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Barcodes.Common;

/// <summary>
/// Shared manual/manufacturer barcode conflict validator & registrar used by both
/// RegisterManualProductBarcodeCommand and industry-exempt CreateProductCommand (DEC-03).
/// </summary>
public static class ManualBarcodeRegistrar
{
    public static async Task<BarcodeDto> RegisterOrReplaceAsync(
        IApplicationDbContext context,
        IBarcodeService barcodeService,
        Guid tenantId,
        int currentUserId,
        Product product,
        string rawBarcodeNumber,
        string? replacementReason,
        CancellationToken cancellationToken)
    {
        // Strictly preserve leading zeros and exact casing/digits
        var scannedCode = rawBarcodeNumber.Trim();

        // 1. Validate if already assigned to this exact product
        if (product.Barcode != null &&
            string.Equals(product.Barcode.BarcodeNumber, scannedCode, StringComparison.OrdinalIgnoreCase))
        {
            throw new BusinessRuleValidationException(
                "BARCODE_ALREADY_ASSIGNED_TO_THIS_PRODUCT",
                $"هذا الباركود '{scannedCode}' مسجل بالفعل لهذا المنتج الحالي.");
        }

        // 2. Validate if active on another product
        var existingActive = await context.Barcodes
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
                context.Barcodes.Remove(existingActive);
            }
        }

        // 3. Validate against reservations table
        var existingReservation = await context.BarcodeReservations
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
                    var statusDesc = existingReservation.Status == BarcodeReservation.StatusHistorical
                        ? "ضمن الأرشيف التاريخي لـ"
                        : "مخصص لـ";
                    throw new BusinessRuleValidationException(
                        "BARCODE_CONFLICT_RESERVED_FOR_ANOTHER_PRODUCT",
                        $"تعذر تسجيل الباركود: الرمز '{scannedCode}' محجوز مسبقاً {statusDesc} المنتج '{conflictName}' ولا يمكن إعادة استخدامه.");
                }

                if (existingReservation.Status == BarcodeReservation.StatusHistorical)
                {
                    throw new BusinessRuleValidationException(
                        "BARCODE_CONFLICT_HISTORICAL",
                        $"الرمز '{scannedCode}' تم استخدامه وأرشفته مسبقاً لهذا المنتج، ولا يمكن إعادة استخدامه وفقاً لقواعد حماية نزاهة الباركود.");
                }
            }
        }

        // 4. Auto-detect barcode format (symbology)
        var symbology = barcodeService.DetectSymbology(scannedCode);

        // 5. Replace existing active barcode or attach initial barcode
        if (product.Barcode != null)
        {
            var oldBarcodeNumber = product.Barcode.BarcodeNumber;

            var oldReservation = await context.BarcodeReservations
                .FirstOrDefaultAsync(r => r.TenantId == tenantId && r.BarcodeNumber == oldBarcodeNumber, cancellationToken);
            oldReservation?.MarkAsHistorical();

            var history = new BarcodeHistory(
                product.Id,
                oldBarcodeNumber,
                scannedCode,
                currentUserId,
                replacementReason ?? "تسجيل واستبدال بباركود مصنعي يدوي");
            context.BarcodeHistories.Add(history);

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
                context.BarcodeReservations.Add(newReservation);
            }

            product.Barcode.UpdateBarcodeNumber(
                scannedCode,
                symbology,
                Barcode.SourceManual,
                DateTime.UtcNow);
        }
        else
        {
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
                context.BarcodeReservations.Add(reservation);
            }

            var barcode = new Barcode(product.Id, scannedCode, symbology, Barcode.SourceManual);
            context.Barcodes.Add(barcode);
        }

        try
        {
            await context.SaveChangesAsync(cancellationToken);
        }
        catch (Exception ex) when (ex is DbUpdateException or ArgumentException)
        {
            throw new BusinessRuleValidationException(
                "BARCODE_CONFLICT_ASSIGNED_TO_ANOTHER_PRODUCT",
                $"تعذر تسجيل الباركود: الرمز '{scannedCode}' مسجل بالفعل لمنتج آخر.");
        }

        var imageBase64 = barcodeService.GenerateBarcodeImagePngBase64(scannedCode, symbology);
        return new BarcodeDto(
            product.Id,
            scannedCode,
            symbology,
            imageBase64,
            IsNewlyAssigned: true,
            BarcodeSource: Barcode.SourceManual);
    }
}
