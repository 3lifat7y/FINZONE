using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Customers.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Customers.Commands.AdjustCustomerBalance;

public record AdjustCustomerBalanceCommand(
    int CustomerId,
    decimal AdjustmentAmount,
    string Reason) : IRequest<CustomerBalanceAdjustmentDto>;

public class AdjustCustomerBalanceCommandValidator : AbstractValidator<AdjustCustomerBalanceCommand>
{
    public AdjustCustomerBalanceCommandValidator()
    {
        RuleFor(x => x.CustomerId).GreaterThan(0).WithMessage("Valid customer ID is required.");

        RuleFor(x => x.Reason)
            .NotEmpty().WithMessage("A reason is mandatory for manual balance adjustments.")
            .MaximumLength(250).WithMessage("Reason cannot exceed 250 characters.");
    }
}

public class AdjustCustomerBalanceCommandHandler : IRequestHandler<AdjustCustomerBalanceCommand, CustomerBalanceAdjustmentDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;

    public AdjustCustomerBalanceCommandHandler(
        IApplicationDbContext context,
        ICurrentUserService currentUserService)
    {
        _context = context;
        _currentUserService = currentUserService;
    }

    public async Task<CustomerBalanceAdjustmentDto> Handle(AdjustCustomerBalanceCommand request, CancellationToken cancellationToken)
    {
        var customer = await _context.Customers
            .FirstOrDefaultAsync(c => c.Id == request.CustomerId, cancellationToken);

        if (customer == null)
        {
            throw new EntityNotFoundException(nameof(Customer), request.CustomerId);
        }

        var currentUserId = _currentUserService.UserId ?? 1;
        var now = DateTime.UtcNow;

        var balanceBefore = customer.OutstandingBalance;
        customer.AdjustBalance(request.AdjustmentAmount);
        var balanceAfter = customer.OutstandingBalance;

        // Decision 08: Dedicated manual adjustment audit trail
        var audit = new CustomerBalanceAdjustment(
            customer.Id,
            request.AdjustmentAmount,
            balanceBefore,
            balanceAfter,
            request.Reason,
            currentUserId,
            now);

        _context.CustomerBalanceAdjustments.Add(audit);
        await _context.SaveChangesAsync(cancellationToken);

        return new CustomerBalanceAdjustmentDto(
            audit.Id,
            customer.Id,
            balanceBefore,
            request.AdjustmentAmount,
            balanceAfter,
            audit.Reason,
            now,
            currentUserId);
    }
}
