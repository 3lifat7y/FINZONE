using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Pos.Commands.AddPaymentToInvoice;

public record AddPaymentToInvoiceCommand(
    int InvoiceId,
    decimal Amount,
    string PaymentMethod) : IRequest<PaymentResultDto>;

public class AddPaymentToInvoiceCommandValidator : AbstractValidator<AddPaymentToInvoiceCommand>
{
    public AddPaymentToInvoiceCommandValidator()
    {
        RuleFor(x => x.InvoiceId).GreaterThan(0).WithMessage("Valid invoice ID is required.");
        RuleFor(x => x.Amount).GreaterThan(0).WithMessage("Payment amount must be greater than zero.");
        RuleFor(x => x.PaymentMethod)
            .NotEmpty().WithMessage("Payment method is required.")
            .Must(m => Domain.Constants.PaymentMethod.All.Contains(m))
            .WithMessage("Supported payment methods: Cash, ElectronicWallet.");
    }
}

public class AddPaymentToInvoiceCommandHandler : IRequestHandler<AddPaymentToInvoiceCommand, PaymentResultDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;

    public AddPaymentToInvoiceCommandHandler(
        IApplicationDbContext context,
        ICurrentUserService currentUserService)
    {
        _context = context;
        _currentUserService = currentUserService;
    }

    public async Task<PaymentResultDto> Handle(AddPaymentToInvoiceCommand request, CancellationToken cancellationToken)
    {
        var invoice = await _context.SalesInvoices
            .Include(i => i.Payments)
            .FirstOrDefaultAsync(i => i.Id == request.InvoiceId, cancellationToken);

        if (invoice == null)
        {
            throw new EntityNotFoundException(nameof(SalesInvoice), request.InvoiceId);
        }

        if (invoice.Status != SalesInvoiceStatus.Completed)
        {
            throw new BusinessRuleValidationException("CANNOT_PAY_DRAFT_INVOICE", "Cannot add payment to a draft invoice; complete the sale first.");
        }

        if (invoice.PaymentStatus == SalesInvoicePaymentStatus.Paid || invoice.RemainingAmount == 0)
        {
            throw new BusinessRuleValidationException("INVOICE_ALREADY_PAID", "Invoice is already fully paid.");
        }

        if (request.Amount > invoice.RemainingAmount)
        {
            throw new BusinessRuleValidationException("OVERPAYMENT_NOT_ALLOWED", "Payment amount exceeds remaining balance.");
        }

        var cashierUserId = _currentUserService.UserId ?? 1;
        var now = DateTime.UtcNow;

        // Atomic record creation and balance mutation (Correction 1 & Decision 04)
        var payment = invoice.AddPayment(request.Amount, request.PaymentMethod, cashierUserId, now);

        // Invariant Decision 08: Customer.OutstandingBalance is NOT modified by invoice payments
        await _context.SaveChangesAsync(cancellationToken);

        return new PaymentResultDto(
            payment.Id,
            invoice.Id,
            payment.Amount,
            payment.PaymentMethod,
            invoice.PaidAmount,
            invoice.RemainingAmount,
            invoice.PaymentStatus);
    }
}
