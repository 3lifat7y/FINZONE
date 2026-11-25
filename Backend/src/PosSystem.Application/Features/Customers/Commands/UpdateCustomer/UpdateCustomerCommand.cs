using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Customers.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Customers.Commands.UpdateCustomer;

public record UpdateCustomerCommand(
    int Id,
    string Name,
    string PhoneNumber,
    string? Allergies = null,
    string? ChronicConditions = null,
    string? InsuranceProvider = null,
    decimal? DiscountRate = null) : IRequest<CustomerDto>;

public class UpdateCustomerCommandValidator : AbstractValidator<UpdateCustomerCommand>
{
    public UpdateCustomerCommandValidator()
    {
        RuleFor(x => x.Id).GreaterThan(0).WithMessage("Valid customer ID is required.");

        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Customer name is required.")
            .MinimumLength(2).WithMessage("Customer name must be at least 2 characters.")
            .MaximumLength(150).WithMessage("Customer name cannot exceed 150 characters.");

        RuleFor(x => x.PhoneNumber)
            .NotEmpty().WithMessage("Phone number is required.")
            .MinimumLength(3).WithMessage("Phone number must be at least 3 characters.")
            .MaximumLength(20).WithMessage("Phone number cannot exceed 20 characters.");

        When(x => x.DiscountRate.HasValue, () =>
        {
            RuleFor(x => x.DiscountRate!.Value)
                .InclusiveBetween(0m, 100m)
                .WithMessage("Discount rate must be between 0 and 100.");
        });
    }
}

public class UpdateCustomerCommandHandler : IRequestHandler<UpdateCustomerCommand, CustomerDto>
{
    private readonly IApplicationDbContext _context;

    public UpdateCustomerCommandHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<CustomerDto> Handle(UpdateCustomerCommand request, CancellationToken cancellationToken)
    {
        var customer = await _context.Customers
            .FirstOrDefaultAsync(c => c.Id == request.Id, cancellationToken);

        if (customer == null)
        {
            throw new EntityNotFoundException(nameof(Customer), request.Id);
        }

        var trimmedPhone = request.PhoneNumber.Trim();
        var trimmedName = request.Name.Trim();

        // Enforce uniqueness against other customers
        var isTaken = await _context.Customers
            .AnyAsync(c => c.Id != request.Id && c.PhoneNumber.ToLower() == trimmedPhone.ToLower(), cancellationToken);

        if (isTaken)
        {
            throw new BusinessRuleValidationException(
                "PHONE_NUMBER_ALREADY_EXISTS",
                $"A customer with phone number '{trimmedPhone}' already exists.");
        }

        customer.UpdateDetails(
            trimmedName,
            trimmedPhone,
            request.Allergies,
            request.ChronicConditions,
            request.InsuranceProvider,
            request.DiscountRate);
        await _context.SaveChangesAsync(cancellationToken);

        return new CustomerDto(
            customer.Id,
            customer.Name,
            customer.PhoneNumber,
            customer.OutstandingBalance,
            customer.CreatedAtUtc,
            customer.LastModifiedAtUtc,
            customer.Allergies,
            customer.ChronicConditions,
            customer.InsuranceProvider,
            customer.DiscountRate);
    }
}
