using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Features.Purchases.Commands.CancelReceivedPurchaseInvoice;
using PosSystem.Application.Features.Purchases.Commands.ConfirmPurchaseReceiving;
using PosSystem.Application.Features.Purchases.Commands.CreatePurchaseInvoice;
using PosSystem.Application.Features.Purchases.Commands.DeleteDraftPurchaseInvoice;
using PosSystem.Application.Features.Purchases.Commands.UpdateReceivedPurchaseInvoice;
using PosSystem.Application.Features.Purchases.DTOs;
using PosSystem.Application.Features.Purchases.Queries.GetPurchaseInvoiceById;
using PosSystem.Application.Features.Purchases.Queries.GetPurchaseInvoices;
using PosSystem.Domain.Constants;

namespace PosSystem.Api.Controllers;

/// <summary>
/// Supplier purchase invoice intake, line item management, receiving confirmation,
/// and Admin-only reversible cancellation.
/// </summary>
[Authorize(Policy = "Section.Purchases")]
public class PurchasesController : ApiControllerBase
{
    /// <summary>
    /// Retrieve purchase invoices with optional filtering by supplier, invoice number, date range, or status.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<PurchaseInvoiceSummaryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PurchaseInvoiceSummaryDto>>> GetPurchases(
        [FromQuery] int? supplierId,
        [FromQuery] string? invoiceNumber,
        [FromQuery] DateTime? fromDate,
        [FromQuery] DateTime? toDate,
        [FromQuery] string? status)
    {
        var result = await Mediator.Send(new GetPurchaseInvoicesQuery(supplierId, invoiceNumber, fromDate, toDate, status));
        return Ok(result);
    }

    /// <summary>
    /// Retrieve full details of a single purchase invoice by ID.
    /// </summary>
    [HttpGet("{id:int}")]
    [ProducesResponseType(typeof(PurchaseInvoiceDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<PurchaseInvoiceDto>> GetPurchaseById(int id)
    {
        var result = await Mediator.Send(new GetPurchaseInvoiceByIdQuery(id));
        return Ok(result);
    }

    /// <summary>
    /// Create a new purchase invoice in Draft status (enforces global invoice number uniqueness per Decision 05).
    /// </summary>
    [HttpPost]
    [ProducesResponseType(typeof(PurchaseInvoiceDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<PurchaseInvoiceDto>> CreatePurchase([FromBody] CreatePurchaseInvoiceCommand command)
    {
        var result = await Mediator.Send(command);
        return CreatedAtAction(nameof(GetPurchaseById), new { id = result.Id }, result);
    }

    /// <summary>
    /// Confirm goods receiving for a purchase invoice, initializing or incrementing physical inventory (Decision 11).
    /// </summary>
    [HttpPost("{id:int}/confirm-receiving")]
    [ProducesResponseType(typeof(PurchaseInvoiceDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<PurchaseInvoiceDto>> ConfirmReceiving(int id)
    {
        var result = await Mediator.Send(new ConfirmPurchaseReceivingCommand(id));
        return Ok(result);
    }

    /// <summary>
    /// Update a purchase invoice. Modifying Draft invoices is permitted for Section.Purchases users;
    /// modifying Received invoices requires Admin role and recalculates stock deltas atomically (Decisions 06 & 09).
    /// </summary>
    [HttpPut("{id:int}")]
    [ProducesResponseType(typeof(PurchaseInvoiceDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<PurchaseInvoiceDto>> UpdatePurchase(int id, [FromBody] UpdatePurchaseRequest request)
    {
        var command = new UpdateReceivedPurchaseInvoiceCommand(id, request.SupplierId, request.InvoiceDate, request.Items, request.InvoiceNumber);
        var result = await Mediator.Send(command);
        return Ok(result);
    }

    /// <summary>
    /// Exclusive cancellation of a received purchase invoice with atomic inventory reversal (Decisions 06 & 09).
    /// </summary>
    [HttpPost("{id:int}/cancel")]
    [Authorize(Policy = "Purchases.CancelReceived")]
    [ProducesResponseType(typeof(PurchaseInvoiceDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<PurchaseInvoiceDto>> CancelPurchase(int id, [FromBody] CancelPurchaseRequest? request)
    {
        var command = new CancelReceivedPurchaseInvoiceCommand(id, request?.CancellationReason);
        var result = await Mediator.Send(command);
        return Ok(result);
    }

    /// <summary>
    /// Delete a draft purchase invoice. Deleting received or cancelled invoices is strictly rejected (Decision 06 + Correction 3).
    /// </summary>
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeletePurchase(int id)
    {
        await Mediator.Send(new DeleteDraftPurchaseInvoiceCommand(id));
        return NoContent();
    }
}

public record UpdatePurchaseRequest(
    int SupplierId,
    DateTime InvoiceDate,
    List<PurchaseItemInputDto> Items,
    string? InvoiceNumber = null);

public record CancelPurchaseRequest(string? CancellationReason = null);
