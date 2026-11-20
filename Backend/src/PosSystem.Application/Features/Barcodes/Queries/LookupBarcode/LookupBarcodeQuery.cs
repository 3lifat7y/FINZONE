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

    public LookupBarcodeQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<BarcodeLookupDto> Handle(LookupBarcodeQuery request, CancellationToken cancellationToken)
    {
        var trimmedCode = request.BarcodeNumber.Trim();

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
                barcode.BarcodeNumber);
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
