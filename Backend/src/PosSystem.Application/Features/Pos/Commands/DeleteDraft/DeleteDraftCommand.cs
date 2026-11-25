using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Pos.Commands.DeleteDraft;

public record DeleteDraftCommand(int Id) : IRequest;

public class DeleteDraftCommandHandler : IRequestHandler<DeleteDraftCommand>
{
    private readonly IApplicationDbContext _context;

    public DeleteDraftCommandHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task Handle(DeleteDraftCommand request, CancellationToken cancellationToken)
    {
        var invoice = await _context.SalesInvoices
            .Include(i => i.Items)
            .FirstOrDefaultAsync(i => i.Id == request.Id, cancellationToken);

        if (invoice == null)
        {
            throw new EntityNotFoundException(nameof(SalesInvoice), request.Id);
        }

        if (invoice.Status != SalesInvoiceStatus.Draft)
        {
            throw new BusinessRuleValidationException("ONLY_DRAFTS_CAN_BE_DELETED", "Completed sales invoices cannot be deleted.");
        }

        // Release any RestaurantTable linked to this draft invoice
        var linkedTables = await _context.RestaurantTables
            .Where(t => t.ActiveDraftId == invoice.Id)
            .ToListAsync(cancellationToken);
        foreach (var table in linkedTables)
        {
            table.Release();
        }

        _context.SalesInvoices.Remove(invoice);
        await _context.SaveChangesAsync(cancellationToken);
    }
}
