using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Customers.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Customers.Commands.CreateCustomer;

public record CreateCustomerCommand(
    string Name,
    string PhoneNumber,
    decimal InitialBalance = 0m,
    string? Allergies = null,
    string? ChronicConditions = null,
    string? InsuranceProvider = null,
    decimal? DiscountRate = null) : IRequest<CustomerDto>;

public class CreateCustomerCommandValidator : AbstractValidator<CreateCustomerCommand>
{
    public CreateCustomerCommandValidator()
    {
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

public class CreateCustomerCommandHandler : IRequestHandler<CreateCustomerCommand, CustomerDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;

    public CreateCustomerCommandHandler(
        IApplicationDbContext context,
        ICurrentUserService currentUserService)
    {
        _context = context;
        _currentUserService = currentUserService;
    }

    public async Task<CustomerDto> Handle(CreateCustomerCommand request, CancellationToken cancellationToken)
    {
        var trimmedPhone = request.PhoneNumber.Trim();
        var trimmedName = request.Name.Trim();

        // Enforce phone number uniqueness among active customers
        var exists = await _context.Customers
            .AnyAsync(c => c.PhoneNumber.ToLower() == trimmedPhone.ToLower(), cancellationToken);

        if (exists)
        {
            throw new BusinessRuleValidationException(
                "PHONE_NUMBER_ALREADY_EXISTS",
                $"A customer with phone number '{trimmedPhone}' already exists.");
        }

        var customer = new Customer(
            trimmedName,
            trimmedPhone,
            request.InitialBalance,
            request.Allergies,
            request.ChronicConditions,
            request.InsuranceProvider,
            request.DiscountRate);
        _context.Customers.Add(customer);

        // Persist customer first so database-generated customer.Id is available for the initial balance audit record
        await _context.SaveChangesAsync(cancellationToken);

        var currentUserId = _currentUserService.UserId ?? 1;

        if (request.InitialBalance != 0m)
        {
            var initialAudit = new CustomerBalanceAdjustment(
                customer.Id,
                request.InitialBalance,
                balanceBefore: 0m,
                balanceAfter: request.InitialBalance,
                reason: "Initial customer opening balance",
                adjustedByUserId: currentUserId,
                adjustedAtUtc: DateTime.UtcNow);

            _context.CustomerBalanceAdjustments.Add(initialAudit);
            await _context.SaveChangesAsync(cancellationToken);
        }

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
