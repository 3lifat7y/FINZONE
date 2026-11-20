using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Suppliers.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Suppliers.Commands.UpdateSupplier;

public record UpdateSupplierCommand(
    int Id,
    string Name,
    string? ContactPerson = null,
    string? PhoneNumber = null,
    string? Address = null) : IRequest<SupplierDto>;

public class UpdateSupplierCommandValidator : AbstractValidator<UpdateSupplierCommand>
{
    public UpdateSupplierCommandValidator()
    {
        RuleFor(x => x.Id)
            .GreaterThan(0).WithMessage("Valid supplier ID is required.");

        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Supplier name is required.")
            .MinimumLength(2).WithMessage("Supplier name must be at least 2 characters.")
            .MaximumLength(150).WithMessage("Supplier name cannot exceed 150 characters.");

        RuleFor(x => x.ContactPerson)
            .MaximumLength(100).WithMessage("Contact person cannot exceed 100 characters.");

        RuleFor(x => x.PhoneNumber)
            .MaximumLength(20).WithMessage("Phone number cannot exceed 20 characters.");

        RuleFor(x => x.Address)
            .MaximumLength(250).WithMessage("Address cannot exceed 250 characters.");
    }
}

public class UpdateSupplierCommandHandler : IRequestHandler<UpdateSupplierCommand, SupplierDto>
{
    private readonly IApplicationDbContext _context;

    public UpdateSupplierCommandHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<SupplierDto> Handle(UpdateSupplierCommand request, CancellationToken cancellationToken)
    {
        var supplier = await _context.Suppliers
            .FirstOrDefaultAsync(s => s.Id == request.Id, cancellationToken);

        if (supplier == null)
        {
            throw new EntityNotFoundException(nameof(Supplier), request.Id);
        }

        var trimmedName = request.Name.Trim();

        // Enforce uniqueness against other active suppliers
        var isTaken = await _context.Suppliers
            .AnyAsync(s => s.Id != request.Id && s.Name.ToLower() == trimmedName.ToLower(), cancellationToken);

        if (isTaken)
        {
            throw new BusinessRuleValidationException("SUPPLIER_NAME_ALREADY_EXISTS", $"A supplier with name '{trimmedName}' already exists.");
        }

        supplier.UpdateDetails(trimmedName, request.ContactPerson, request.PhoneNumber, request.Address);
        await _context.SaveChangesAsync(cancellationToken);

        return new SupplierDto(
            supplier.Id,
            supplier.Name,
            supplier.ContactPerson,
            supplier.PhoneNumber,
            supplier.Address,
            supplier.CreatedAtUtc,
            supplier.LastModifiedAtUtc);
    }
}
