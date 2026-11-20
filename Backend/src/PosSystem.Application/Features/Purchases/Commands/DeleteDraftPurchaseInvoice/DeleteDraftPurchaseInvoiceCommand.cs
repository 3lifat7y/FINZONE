using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Purchases.Commands.DeleteDraftPurchaseInvoice;

public record DeleteDraftPurchaseInvoiceCommand(int Id) : IRequest<Unit>;

public class DeleteDraftPurchaseInvoiceCommandValidator : AbstractValidator<DeleteDraftPurchaseInvoiceCommand>
{
    public DeleteDraftPurchaseInvoiceCommandValidator()
    {
        RuleFor(x => x.Id).GreaterThan(0).WithMessage("Valid purchase invoice ID is required.");
    }
}

public class DeleteDraftPurchaseInvoiceCommandHandler : IRequestHandler<DeleteDraftPurchaseInvoiceCommand, Unit>
{
    private readonly IApplicationDbContext _context;

    public DeleteDraftPurchaseInvoiceCommandHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<Unit> Handle(DeleteDraftPurchaseInvoiceCommand request, CancellationToken cancellationToken)
    {
        var invoice = await _context.PurchaseInvoices
            .Include(p => p.Items)
            .FirstOrDefaultAsync(p => p.Id == request.Id, cancellationToken);

        if (invoice == null)
        {
            throw new EntityNotFoundException(nameof(PurchaseInvoice), request.Id);
        }

        // Strict Decision 06 + Correction 3: Received invoices CANNOT be deleted
        if (invoice.Status == PurchaseInvoiceStatus.Received)
        {
            throw new BusinessRuleValidationException(
                "RECEIVED_INVOICE_CANNOT_BE_DELETED",
                "Received invoices cannot be deleted; use POST /api/v1/purchases/{id}/cancel instead.");
        }

        if (invoice.Status == PurchaseInvoiceStatus.Cancelled)
        {
            throw new BusinessRuleValidationException(
                "CANCELLED_INVOICE_CANNOT_BE_DELETED",
                "Cancelled invoices cannot be deleted.");
        }

        // Draft invoice can be deleted cleanly
        _context.PurchaseInvoices.Remove(invoice);
        await _context.SaveChangesAsync(cancellationToken);

        return Unit.Value;
    }
}
