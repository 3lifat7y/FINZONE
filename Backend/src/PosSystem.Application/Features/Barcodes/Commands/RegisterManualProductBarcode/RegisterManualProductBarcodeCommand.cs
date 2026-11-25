using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Barcodes.Common;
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

        return await ManualBarcodeRegistrar.RegisterOrReplaceAsync(
            _context,
            _barcodeService,
            tenantId,
            currentUserId,
            product,
            request.BarcodeNumber,
            request.ReplacementReason,
            cancellationToken);
    }
}
