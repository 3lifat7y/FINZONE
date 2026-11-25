using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Barcodes.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Barcodes.Queries.GetProductBarcodeLabel;

public record GetProductBarcodeLabelQuery(int ProductId) : IRequest<BarcodeLabelDto>;

public class GetProductBarcodeLabelQueryHandler : IRequestHandler<GetProductBarcodeLabelQuery, BarcodeLabelDto>
{
    private readonly IApplicationDbContext _context;
    private readonly IBarcodeService _barcodeService;

    public GetProductBarcodeLabelQueryHandler(
        IApplicationDbContext context,
        IBarcodeService barcodeService)
    {
        _context = context;
        _barcodeService = barcodeService;
    }

    public async Task<BarcodeLabelDto> Handle(GetProductBarcodeLabelQuery request, CancellationToken cancellationToken)
    {
        var product = await _context.Products
            .AsNoTracking()
            .Include(p => p.Barcode)
            .FirstOrDefaultAsync(p => p.Id == request.ProductId, cancellationToken);

        if (product == null)
        {
            throw new EntityNotFoundException(nameof(Product), request.ProductId);
        }

        if (product.Barcode == null)
        {
            throw new BusinessRuleValidationException(
                "PRODUCT_HAS_NO_BARCODE",
                $"Product '{product.Name}' does not have an assigned barcode. Generate a barcode first.");
        }

        var imageBase64 = _barcodeService.GenerateBarcodeImagePngBase64(
            product.Barcode.BarcodeNumber,
            product.Barcode.BarcodeFormat);

        // Strict Decision 01: Display Selling Price strictly; Purchase Price and Supplier Name omitted
        return new BarcodeLabelDto(
            product.Name,
            product.SellingPrice,
            imageBase64,
            product.Barcode.BarcodeNumber,
            product.Barcode.BarcodeFormat,
            product.Barcode.Source,
            product.AttributesJson);
    }
}
