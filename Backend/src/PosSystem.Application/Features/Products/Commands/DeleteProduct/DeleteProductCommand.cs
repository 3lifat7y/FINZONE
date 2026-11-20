using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Products.Commands.DeleteProduct;

public record DeleteProductCommand(int Id) : IRequest<Unit>;

public class DeleteProductCommandValidator : AbstractValidator<DeleteProductCommand>
{
    public DeleteProductCommandValidator()
    {
        RuleFor(x => x.Id)
            .GreaterThan(0).WithMessage("Valid product ID is required.");
    }
}

public class DeleteProductCommandHandler : IRequestHandler<DeleteProductCommand, Unit>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;

    public DeleteProductCommandHandler(
        IApplicationDbContext context,
        ICurrentUserService currentUserService)
    {
        _context = context;
        _currentUserService = currentUserService;
    }

    public async Task<Unit> Handle(DeleteProductCommand request, CancellationToken cancellationToken)
    {
        var product = await _context.Products
            .Include(p => p.Barcode)
            .FirstOrDefaultAsync(p => p.Id == request.Id, cancellationToken);

        if (product == null)
        {
            throw new EntityNotFoundException(nameof(Product), request.Id);
        }

        // Release barcode from active barcodes table so it immediately becomes available for reuse
        if (product.Barcode != null)
        {
            _context.Barcodes.Remove(product.Barcode);
        }

        var reservations = await _context.BarcodeReservations
            .Where(r => r.ProductId == product.Id)
            .ToListAsync(cancellationToken);

        foreach (var reservation in reservations)
        {
            reservation.Release();
        }

        product.IsDeleted = true;
        product.DeletedAtUtc = DateTime.UtcNow;
        product.DeletedByUserId = _currentUserService.UserId;

        await _context.SaveChangesAsync(cancellationToken);

        return Unit.Value;
    }
}
