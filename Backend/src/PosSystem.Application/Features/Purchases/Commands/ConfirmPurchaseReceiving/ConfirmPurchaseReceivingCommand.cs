using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Purchases.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Purchases.Commands.ConfirmPurchaseReceiving;

public record ConfirmPurchaseReceivingCommand(int Id) : IRequest<PurchaseInvoiceDto>;

public class ConfirmPurchaseReceivingCommandValidator : AbstractValidator<ConfirmPurchaseReceivingCommand>
{
    public ConfirmPurchaseReceivingCommandValidator()
    {
        RuleFor(x => x.Id).GreaterThan(0).WithMessage("Valid purchase invoice ID is required.");
    }
}

public class ConfirmPurchaseReceivingCommandHandler : IRequestHandler<ConfirmPurchaseReceivingCommand, PurchaseInvoiceDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;

    public ConfirmPurchaseReceivingCommandHandler(
        IApplicationDbContext context,
        ICurrentUserService currentUserService)
    {
        _context = context;
        _currentUserService = currentUserService;
    }

    public async Task<PurchaseInvoiceDto> Handle(ConfirmPurchaseReceivingCommand request, CancellationToken cancellationToken)
    {
        var invoice = await _context.PurchaseInvoices
            .Include(p => p.Supplier)
            .Include(p => p.Items)
                .ThenInclude(i => i.Product)
                    .ThenInclude(pr => pr!.Barcode)
            .Include(p => p.CreatedByUser)
            .Include(p => p.ReceivedByUser)
            .Include(p => p.CancelledByUser)
            .FirstOrDefaultAsync(p => p.Id == request.Id, cancellationToken);

        if (invoice == null)
        {
            throw new EntityNotFoundException(nameof(PurchaseInvoice), request.Id);
        }

        var now = DateTime.UtcNow;
        var currentUserId = _currentUserService.UserId ?? 1;

        // Transition status to Received
        invoice.ConfirmReceiving(now, currentUserId);

        // First-receiving inventory initialization / increment (Decision 11)
        foreach (var item in invoice.Items)
        {
            var inventoryItem = await _context.InventoryItems
                .FirstOrDefaultAsync(i => i.ProductId == item.ProductId, cancellationToken);

            if (inventoryItem == null)
            {
                // First-receiving provisioning: creates the initial inventory record
                inventoryItem = new InventoryItem(item.ProductId, item.Quantity, now);
                _context.InventoryItems.Add(inventoryItem);
            }
            else
            {
                // Subsequent receipt: increment existing stock
                inventoryItem.Increment(item.Quantity, now);
            }
        }

        await _context.SaveChangesAsync(cancellationToken);

        var recordedByName = invoice.CreatedByUser?.FullName
            ?? (!string.IsNullOrWhiteSpace(invoice.CreatedByUser?.Username)
                ? invoice.CreatedByUser.Username
                : (invoice.CreatedByUserId == 1 ? "المدير العام" : null));

        var receivedByName = invoice.ReceivedByUser?.FullName
            ?? (!string.IsNullOrWhiteSpace(invoice.ReceivedByUser?.Username)
                ? invoice.ReceivedByUser.Username
                : null);

        var cancelledByName = invoice.CancelledByUser?.FullName
            ?? (!string.IsNullOrWhiteSpace(invoice.CancelledByUser?.Username)
                ? invoice.CancelledByUser.Username
                : null);

        return new PurchaseInvoiceDto(
            invoice.Id,
            invoice.InvoiceNumber,
            invoice.SupplierId,
            invoice.Supplier?.Name ?? string.Empty,
            invoice.InvoiceDate,
            invoice.TotalAmount,
            invoice.Status,
            invoice.ReceivedAtUtc,
            invoice.CancelledAtUtc,
            invoice.CancelledByUserId,
            invoice.CancellationReason,
            invoice.CreatedAtUtc,
            invoice.Items.Select(i => new PurchaseInvoiceItemDto(
                i.Id,
                i.ProductId,
                i.ProductNameSnapshot,
                i.Quantity,
                i.ActualPurchasePricePerUnit,
                i.LineTotal,
                i.Product?.Barcode?.BarcodeNumber)).ToList(),
            invoice.CreatedByUserId,
            recordedByName,
            invoice.ReceivedByUserId,
            receivedByName,
            cancelledByName);
    }
}
