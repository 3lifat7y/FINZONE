using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Industry.Restaurant;

public record RestaurantTableDto(
    int Id,
    string TableNumber,
    string Name,
    string Zone,
    int Capacity,
    string Status,
    int? ActiveDraftId);

public record KitchenOrderTicketDto(
    int Id,
    string OrderNumber,
    int? SalesInvoiceId,
    int? RestaurantTableId,
    string? TableName,
    string Station,
    string Status,
    string? Notes,
    string ItemsSnapshotJson,
    DateTime CreatedAtUtc,
    DateTime? CompletedAtUtc);

public record GetRestaurantTablesQuery : IRequest<IReadOnlyList<RestaurantTableDto>>;

public class GetRestaurantTablesQueryHandler : IRequestHandler<GetRestaurantTablesQuery, IReadOnlyList<RestaurantTableDto>>
{
    private readonly IApplicationDbContext _context;

    public GetRestaurantTablesQueryHandler(IApplicationDbContext context) => _context = context;

    public async Task<IReadOnlyList<RestaurantTableDto>> Handle(GetRestaurantTablesQuery request, CancellationToken cancellationToken)
    {
        return await _context.RestaurantTables
            .AsNoTracking()
            .OrderBy(t => t.Zone)
            .ThenBy(t => t.TableNumber)
            .Select(t => new RestaurantTableDto(t.Id, t.TableNumber, t.Name, t.Zone, t.Capacity, t.Status, t.ActiveDraftId))
            .ToListAsync(cancellationToken);
    }
}

public record UpsertRestaurantTableCommand(
    int? Id,
    string TableNumber,
    string Name,
    string Zone,
    int Capacity,
    string? Status = null,
    int? ActiveDraftId = null) : IRequest<RestaurantTableDto>;

public class UpsertRestaurantTableCommandHandler : IRequestHandler<UpsertRestaurantTableCommand, RestaurantTableDto>
{
    private readonly IApplicationDbContext _context;

    public UpsertRestaurantTableCommandHandler(IApplicationDbContext context) => _context = context;

    public async Task<RestaurantTableDto> Handle(UpsertRestaurantTableCommand request, CancellationToken cancellationToken)
    {
        var trimmedNo = (request.TableNumber ?? string.Empty).Trim();
        var duplicate = await _context.RestaurantTables
            .AnyAsync(t => t.Id != (request.Id ?? 0) && t.TableNumber.ToLower() == trimmedNo.ToLower(), cancellationToken);
        if (duplicate)
        {
            throw new BusinessRuleValidationException("TABLE_NUMBER_EXISTS", $"رقم الطاولة '{trimmedNo}' مسجل مسبقاً.");
        }

        RestaurantTable table;
        if (request.Id.HasValue && request.Id.Value > 0)
        {
            table = await _context.RestaurantTables.FirstOrDefaultAsync(t => t.Id == request.Id.Value, cancellationToken)
                ?? throw new EntityNotFoundException(nameof(RestaurantTable), request.Id.Value);

            table.UpdateDetails(trimmedNo, request.Name, request.Zone, request.Capacity);
            if (!string.IsNullOrWhiteSpace(request.Status))
            {
                table.SetStatus(request.Status.Trim(), request.ActiveDraftId);
            }
        }
        else
        {
            table = new RestaurantTable(trimmedNo, request.Name, request.Zone, request.Capacity);
            if (!string.IsNullOrWhiteSpace(request.Status))
            {
                table.SetStatus(request.Status.Trim(), request.ActiveDraftId);
            }
            _context.RestaurantTables.Add(table);
        }

        await _context.SaveChangesAsync(cancellationToken);
        return new RestaurantTableDto(table.Id, table.TableNumber, table.Name, table.Zone, table.Capacity, table.Status, table.ActiveDraftId);
    }
}

public record DeleteRestaurantTableCommand(int Id) : IRequest;

public class DeleteRestaurantTableCommandHandler : IRequestHandler<DeleteRestaurantTableCommand>
{
    private readonly IApplicationDbContext _context;

    public DeleteRestaurantTableCommandHandler(IApplicationDbContext context) => _context = context;

    public async Task Handle(DeleteRestaurantTableCommand request, CancellationToken cancellationToken)
    {
        var table = await _context.RestaurantTables.FirstOrDefaultAsync(t => t.Id == request.Id, cancellationToken)
            ?? throw new EntityNotFoundException(nameof(RestaurantTable), request.Id);

        table.IsDeleted = true;
        table.DeletedAtUtc = DateTime.UtcNow;
        await _context.SaveChangesAsync(cancellationToken);
    }
}

public record GetKitchenOrdersQuery(string? Status = null) : IRequest<IReadOnlyList<KitchenOrderTicketDto>>;

public class GetKitchenOrdersQueryHandler : IRequestHandler<GetKitchenOrdersQuery, IReadOnlyList<KitchenOrderTicketDto>>
{
    private readonly IApplicationDbContext _context;

    public GetKitchenOrdersQueryHandler(IApplicationDbContext context) => _context = context;

    public async Task<IReadOnlyList<KitchenOrderTicketDto>> Handle(GetKitchenOrdersQuery request, CancellationToken cancellationToken)
    {
        var query = _context.KitchenOrderTickets.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(request.Status))
        {
            var status = request.Status.Trim();
            query = query.Where(k => k.Status == status);
        }

        return await query
            .OrderByDescending(k => k.CreatedAtUtc)
            .Take(100)
            .Select(k => new KitchenOrderTicketDto(
                k.Id,
                k.OrderNumber,
                k.SalesInvoiceId,
                k.RestaurantTableId,
                k.TableName,
                k.Station,
                k.Status,
                k.Notes,
                k.ItemsSnapshotJson,
                k.CreatedAtUtc,
                k.CompletedAtUtc))
            .ToListAsync(cancellationToken);
    }
}

public record CreateKitchenOrderTicketCommand(
    string ItemsSnapshotJson,
    string Station = "المطبخ الرئيسي",
    int? SalesInvoiceId = null,
    int? RestaurantTableId = null,
    string? TableName = null,
    string? Notes = null) : IRequest<KitchenOrderTicketDto>;

public class CreateKitchenOrderTicketCommandHandler : IRequestHandler<CreateKitchenOrderTicketCommand, KitchenOrderTicketDto>
{
    private readonly IApplicationDbContext _context;

    public CreateKitchenOrderTicketCommandHandler(IApplicationDbContext context) => _context = context;

    public async Task<KitchenOrderTicketDto> Handle(CreateKitchenOrderTicketCommand request, CancellationToken cancellationToken)
    {
        var orderNumber = $"KOT-{DateTime.UtcNow:yyyyMMddHHmmss}-{Random.Shared.Next(100, 999)}";
        var ticket = new KitchenOrderTicket(
            orderNumber,
            request.ItemsSnapshotJson,
            request.Station,
            request.SalesInvoiceId,
            request.RestaurantTableId,
            request.TableName,
            request.Notes);

        _context.KitchenOrderTickets.Add(ticket);

        if (request.RestaurantTableId.HasValue && request.RestaurantTableId.Value > 0)
        {
            var isCompletedInvoice = request.SalesInvoiceId.HasValue && await _context.SalesInvoices
                .AsNoTracking()
                .AnyAsync(i => i.Id == request.SalesInvoiceId.Value && i.Status == SalesInvoiceStatus.Completed, cancellationToken);

            if (!isCompletedInvoice)
            {
                var table = await _context.RestaurantTables
                    .FirstOrDefaultAsync(t => t.Id == request.RestaurantTableId.Value, cancellationToken);
                if (table != null)
                {
                    table.SetStatus(RestaurantTableStatus.Occupied, request.SalesInvoiceId);
                }
            }
        }

        await _context.SaveChangesAsync(cancellationToken);

        return new KitchenOrderTicketDto(
            ticket.Id,
            ticket.OrderNumber,
            ticket.SalesInvoiceId,
            ticket.RestaurantTableId,
            ticket.TableName,
            ticket.Station,
            ticket.Status,
            ticket.Notes,
            ticket.ItemsSnapshotJson,
            ticket.CreatedAtUtc,
            ticket.CompletedAtUtc);
    }
}

public record UpdateKitchenOrderStatusCommand(int Id, string Status) : IRequest<KitchenOrderTicketDto>;

public class UpdateKitchenOrderStatusCommandHandler : IRequestHandler<UpdateKitchenOrderStatusCommand, KitchenOrderTicketDto>
{
    private readonly IApplicationDbContext _context;

    public UpdateKitchenOrderStatusCommandHandler(IApplicationDbContext context) => _context = context;

    public async Task<KitchenOrderTicketDto> Handle(UpdateKitchenOrderStatusCommand request, CancellationToken cancellationToken)
    {
        var ticket = await _context.KitchenOrderTickets.FirstOrDefaultAsync(k => k.Id == request.Id, cancellationToken)
            ?? throw new EntityNotFoundException(nameof(KitchenOrderTicket), request.Id);

        ticket.SetStatus(request.Status, DateTime.UtcNow);
        await _context.SaveChangesAsync(cancellationToken);

        return new KitchenOrderTicketDto(
            ticket.Id,
            ticket.OrderNumber,
            ticket.SalesInvoiceId,
            ticket.RestaurantTableId,
            ticket.TableName,
            ticket.Station,
            ticket.Status,
            ticket.Notes,
            ticket.ItemsSnapshotJson,
            ticket.CreatedAtUtc,
            ticket.CompletedAtUtc);
    }
}
