using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Barcodes.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Barcodes.Queries.LookupBarcode;

public record LookupBarcodeQuery(string BarcodeNumber) : IRequest<BarcodeLookupDto>;

public class LookupBarcodeQueryHandler : IRequestHandler<LookupBarcodeQuery, BarcodeLookupDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IScaleBarcodeParser _scaleBarcodeParser;

    public LookupBarcodeQueryHandler(
        IApplicationDbContext context,
        IScaleBarcodeParser scaleBarcodeParser)
    {
        _context = context;
        _scaleBarcodeParser = scaleBarcodeParser;
    }

    public async Task<BarcodeLookupDto> Handle(LookupBarcodeQuery request, CancellationToken cancellationToken)
    {
        var trimmedCode = request.BarcodeNumber.Trim();

        // 1. Check if the scanned code is an embedded-weight scale barcode (EAN-13 prefix 20-29 or 99)
        var scaleResult = _scaleBarcodeParser.Parse(trimmedCode);
        if (scaleResult.IsScaleBarcode)
        {
            Product? scaleProduct = null;

            // Try resolving by product ID if numeric
            if (scaleResult.ProductId.HasValue)
            {
                scaleProduct = await _context.Products
                    .AsNoTracking()
                    .Include(p => p.Category)
                    .Include(p => p.Supplier)
                    .Include(p => p.Barcode)
                    .FirstOrDefaultAsync(p => p.Id == scaleResult.ProductId.Value && !p.IsDeleted, cancellationToken);
            }

            // If not resolved by ID, try matching barcode catalog by 5-digit product code
            if (scaleProduct == null && !string.IsNullOrWhiteSpace(scaleResult.ProductCode))
            {
                var barcodeMatch = await _context.Barcodes
                    .AsNoTracking()
                    .Include(b => b.Product)
                        .ThenInclude(p => p!.Category)
                    .Include(b => b.Product)
                        .ThenInclude(p => p!.Supplier)
                    .FirstOrDefaultAsync(b => (b.BarcodeNumber == scaleResult.ProductCode ||
                                              b.BarcodeNumber == $"{scaleResult.Prefix}{scaleResult.ProductCode}") &&
                                              b.Product != null && !b.Product.IsDeleted, cancellationToken);

                scaleProduct = barcodeMatch?.Product;
            }

            // If still not resolved, try matching by PLU code in Product.AttributesJson
            if (scaleProduct == null && !string.IsNullOrWhiteSpace(scaleResult.ProductCode))
            {
                var pluExact = scaleResult.ProductCode.Trim();
                var pluTrimmed = pluExact.TrimStart('0');
                var candidates = await _context.Products
                    .AsNoTracking()
                    .Include(p => p.Category)
                    .Include(p => p.Supplier)
                    .Include(p => p.Barcode)
                    .Where(p => !p.IsDeleted &&
                                p.AttributesJson != null &&
                                (p.AttributesJson.Contains(pluExact) ||
                                 (pluTrimmed.Length > 0 && p.AttributesJson.Contains(pluTrimmed))))
                    .ToListAsync(cancellationToken);

                scaleProduct = candidates.FirstOrDefault(p =>
                {
                    if (string.IsNullOrWhiteSpace(p.AttributesJson)) return false;
                    try
                    {
                        using var doc = System.Text.Json.JsonDocument.Parse(p.AttributesJson);
                        string? extracted = null;
                        if (doc.RootElement.TryGetProperty("pluCode", out var pluProp))
                            extracted = pluProp.GetString();
                        else if (doc.RootElement.TryGetProperty("plu", out var pluAlt))
                            extracted = pluAlt.GetString();
                        if (string.IsNullOrWhiteSpace(extracted)) return false;
                        var norm = extracted.Trim();
                        return string.Equals(norm, pluExact, StringComparison.OrdinalIgnoreCase) ||
                               (pluTrimmed.Length > 0 && string.Equals(norm.TrimStart('0'), pluTrimmed, StringComparison.OrdinalIgnoreCase));
                    }
                    catch
                    {
                        return false;
                    }
                });
            }

            if (scaleProduct != null)
            {
                return new BarcodeLookupDto(
                    scaleProduct.Id,
                    scaleProduct.Name,
                    scaleProduct.CategoryId,
                    scaleProduct.Category?.Name,
                    scaleProduct.SupplierId,
                    scaleProduct.Supplier?.Name,
                    scaleProduct.SellingPrice,
                    scaleProduct.DefaultPurchasePrice,
                    scaleProduct.Barcode?.BarcodeNumber ?? trimmedCode,
                    ScannedQuantity: scaleResult.WeightKg ?? 1.000m,
                    IsScaleBarcode: true,
                    AttributesJson: scaleProduct.AttributesJson);
            }
        }

        // 2. Standard exact barcode lookup
        var barcode = await _context.Barcodes
            .AsNoTracking()
            .Include(b => b.Product)
                .ThenInclude(p => p!.Category)
            .Include(b => b.Product)
                .ThenInclude(p => p!.Supplier)
            .FirstOrDefaultAsync(b => b.BarcodeNumber == trimmedCode, cancellationToken);

        if (barcode?.Product != null)
        {
            var p = barcode.Product;
            return new BarcodeLookupDto(
                p.Id,
                p.Name,
                p.CategoryId,
                p.Category?.Name,
                p.SupplierId,
                p.Supplier?.Name,
                p.SellingPrice,
                p.DefaultPurchasePrice,
                barcode.BarcodeNumber,
                ScannedQuantity: 1.000m,
                IsScaleBarcode: false,
                AttributesJson: p.AttributesJson);
        }

        // Check if code was superseded in reservations of an active product
        var reservation = await _context.BarcodeReservations
            .AsNoTracking()
            .Include(r => r.Product)
            .FirstOrDefaultAsync(r => r.BarcodeNumber == trimmedCode, cancellationToken);

        if (reservation != null && reservation.Status == BarcodeReservation.StatusHistorical)
        {
            if (reservation.Product != null && !reservation.Product.IsDeleted)
            {
                throw new BusinessRuleValidationException(
                    "BARCODE_IS_HISTORICAL",
                    $"Barcode '{trimmedCode}' is a historical code superseded by a newer barcode.");
            }
        }

        throw new EntityNotFoundException(nameof(Barcode), trimmedCode);
    }
}
