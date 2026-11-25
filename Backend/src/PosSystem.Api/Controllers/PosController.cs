using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Features.Pos.Commands.AddPaymentToInvoice;
using PosSystem.Application.Features.Pos.Commands.CompleteSale;
using PosSystem.Application.Features.Pos.Commands.DeleteDraft;
using PosSystem.Application.Features.Pos.Commands.SaveSalesDraft;
using PosSystem.Application.Features.Pos.Commands.UpdateStoreIndustryProfile;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Pos.Queries.GetActiveDrafts;
using PosSystem.Application.Features.Pos.Queries.GetDailySummary;
using PosSystem.Application.Features.Pos.Queries.GetDraftById;
using PosSystem.Application.Features.Pos.Queries.GetPosCatalog;
using PosSystem.Application.Features.Pos.Queries.GetSimpleReceipt;
using PosSystem.Application.Features.Pos.Queries.GetStoreIndustryProfile;
using PosSystem.Application.Features.Pos.Queries.GetTodayInvoices;

namespace PosSystem.Api.Controllers;

/// <summary>
/// Home Cashier Workspace & Sales Operations for FINZONE POS.
/// Manages draft persistence (Decision 04), checkout completion, multi-tender payments,
/// simple receipts (Decision 07), and store industry profiles.
/// </summary>
[Authorize(Policy = "Section.Sales")]
public class PosController : ApiControllerBase
{
    /// <summary>
    /// Retrieve unified real-time POS catalog (categories, products with attributes & stock, active drafts)
    /// for the current store's registered industry.
    /// </summary>
    [HttpGet("catalog")]
    [ProducesResponseType(typeof(PosCatalogDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<PosCatalogDto>> GetPosCatalog()
    {
        var result = await Mediator.Send(new GetPosCatalogQuery());
        return Ok(result);
    }

    /// <summary>
    /// Retrieve the current store's industry profile, business activity, and enabled capabilities.
    /// </summary>
    [HttpGet("industry-profile")]
    [HttpGet("profile")]
    [ProducesResponseType(typeof(StoreIndustryProfileDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<StoreIndustryProfileDto>> GetStoreIndustryProfile()
    {
        var result = await Mediator.Send(new GetStoreIndustryProfileQuery());
        return Ok(result);
    }

    /// <summary>
    /// Update or configure the current store's industry profile, business activity, and capabilities.
    /// </summary>
    [HttpPut("industry-profile")]
    [HttpPut("profile")]
    [ProducesResponseType(typeof(StoreIndustryProfileDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<StoreIndustryProfileDto>> UpdateStoreIndustryProfile([FromBody] UpdateStoreIndustryProfileRequest request)
    {
        var command = new UpdateStoreIndustryProfileCommand(
            request.IndustryCode,
            request.SubtypeCode,
            request.Capabilities,
            request.CustomConfigurationsJson
        );
        var result = await Mediator.Send(command);
        return Ok(result);
    }
    /// <summary>
    /// Save a new incomplete sales invoice as Draft. Stock is untouched, payments not recorded.
    /// </summary>
    [HttpPost("drafts")]
    [ProducesResponseType(typeof(SalesInvoiceDraftDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<SalesInvoiceDraftDto>> CreateDraft([FromBody] SaveSalesDraftRequest request)
    {
        var command = new SaveSalesDraftCommand(null, request.CustomerId, request.Items, request.OrderType, request.Notes, request.RestaurantTableId);
        var result = await Mediator.Send(command);
        return Ok(result);
    }

    /// <summary>
    /// Update an existing sales draft. Stock is untouched, payments not recorded.
    /// </summary>
    [HttpPut("drafts/{id:int}")]
    [ProducesResponseType(typeof(SalesInvoiceDraftDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<SalesInvoiceDraftDto>> UpdateDraft(int id, [FromBody] SaveSalesDraftRequest request)
    {
        var command = new SaveSalesDraftCommand(id, request.CustomerId, request.Items, request.OrderType, request.Notes, request.RestaurantTableId);
        var result = await Mediator.Send(command);
        return Ok(result);
    }

    /// <summary>
    /// Retrieve all active sales invoice drafts for the cashier terminal.
    /// </summary>
    [HttpGet("drafts")]
    [ProducesResponseType(typeof(IReadOnlyList<SalesInvoiceDraftSummaryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<SalesInvoiceDraftSummaryDto>>> GetActiveDrafts()
    {
        var result = await Mediator.Send(new GetActiveDraftsQuery());
        return Ok(result);
    }

    /// <summary>
    /// Reopen a saved sales draft by ID for continuation of checkout.
    /// </summary>
    [HttpGet("drafts/{id:int}")]
    [ProducesResponseType(typeof(SalesInvoiceDraftDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<SalesInvoiceDraftDto>> GetDraftById(int id)
    {
        var result = await Mediator.Send(new GetDraftByIdQuery(id));
        return Ok(result);
    }

    /// <summary>
    /// Discard and delete a sales invoice draft.
    /// </summary>
    [HttpDelete("drafts/{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteDraft(int id)
    {
        await Mediator.Send(new DeleteDraftCommand(id));
        return NoContent();
    }

    /// <summary>
    /// Complete a sales invoice: aggregates duplicate lines, deducts stock atomically, and records initial payments.
    /// </summary>
    [HttpPost("drafts/{id:int}/complete")]
    [ProducesResponseType(typeof(CompleteSaleResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<CompleteSaleResultDto>> CompleteSale(int id, [FromBody] CompleteSaleRequest? request)
    {
        var command = new CompleteSaleCommand(id, request?.Payments);
        var result = await Mediator.Send(command);
        return Ok(result);
    }

    /// <summary>
    /// Record a subsequent payment against a completed unpaid or partially paid invoice.
    /// </summary>
    [HttpPost("invoices/{id:int}/payments")]
    [ProducesResponseType(typeof(PaymentResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<PaymentResultDto>> AddPayment(int id, [FromBody] AddPaymentDto request)
    {
        var command = new AddPaymentToInvoiceCommand(id, request.Amount, request.PaymentMethod);
        var result = await Mediator.Send(command);
        return Ok(result);
    }

    /// <summary>
    /// Generate simple sales receipt containing strictly the 9 approved items (Decision 07).
    /// </summary>
    [HttpGet("invoices/{id:int}/receipt")]
    [ProducesResponseType(typeof(SimpleSalesReceiptDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<SimpleSalesReceiptDto>> GetSimpleReceipt(int id)
    {
        var result = await Mediator.Send(new GetSimpleReceiptQuery(id));
        return Ok(result);
    }

    /// <summary>
    /// Retrieve completed sales invoices created today bounded by Cairo local time.
    /// </summary>
    [HttpGet("invoices/today")]
    [ProducesResponseType(typeof(IReadOnlyList<SalesInvoiceSummaryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<SalesInvoiceSummaryDto>>> GetTodayInvoices()
    {
        var result = await Mediator.Send(new GetTodayInvoicesQuery());
        return Ok(result);
    }
}

public record SaveSalesDraftRequest(int? CustomerId, List<DraftItemInput> Items, string? OrderType = null, string? Notes = null, int? RestaurantTableId = null);
public record CompleteSaleRequest(List<PaymentInput>? Payments);
