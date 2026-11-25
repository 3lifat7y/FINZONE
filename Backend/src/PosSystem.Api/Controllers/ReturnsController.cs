using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Features.Returns.Commands;
using PosSystem.Application.Features.Returns.DTOs;
using PosSystem.Application.Features.Returns.Queries;

namespace PosSystem.Api.Controllers;

/// <summary>
/// Sales return processing, inventory restocking, and customer refunds for FINZONE POS.
/// </summary>
[Authorize(Policy = "Section.Sales")]
public class ReturnsController : ApiControllerBase
{
    /// <summary>
    /// Look up a completed sales invoice and calculate eligible returnable items and quantities.
    /// </summary>
    [HttpGet("lookup-invoice/{invoiceIdOrNumber}")]
    [ProducesResponseType(typeof(ReturnableInvoiceLookupDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ReturnableInvoiceLookupDto>> LookupInvoice(string invoiceIdOrNumber)
    {
        var result = await Mediator.Send(new GetReturnableInvoiceItemsQuery(invoiceIdOrNumber));
        return Ok(result);
    }

    /// <summary>
    /// Process and record a sales return transaction, restoring available stock and refunding customer.
    /// </summary>
    [HttpPost]
    [ProducesResponseType(typeof(SaleReturnResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<SaleReturnResultDto>> ProcessReturn([FromBody] ProcessSaleReturnCommand command)
    {
        var result = await Mediator.Send(command);
        return Ok(result);
    }

    /// <summary>
    /// Process a direct Fashion Exchange (returning original variant and issuing replacement variant in one transaction).
    /// </summary>
    [HttpPost("exchange")]
    [ProducesResponseType(typeof(ExchangeFashionItemResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ExchangeFashionItemResultDto>> ExchangeFashionItem([FromBody] ExchangeFashionItemCommand command)
    {
        var result = await Mediator.Send(command);
        return Ok(result);
    }

    /// <summary>
    /// Retrieve paginated returns history with period and search filters in Cairo local time.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(ReturnsListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<ReturnsListResponse>> GetReturns(
        [FromQuery] string? period = null,
        [FromQuery] string? date = null,
        [FromQuery] string? startDate = null,
        [FromQuery] string? endDate = null,
        [FromQuery] int? year = null,
        [FromQuery] int? month = null,
        [FromQuery] string? search = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var query = new GetReturnsListQuery(period, date, startDate, endDate, year, month, search, page, pageSize);
        var result = await Mediator.Send(query);
        return Ok(result);
    }

    /// <summary>
    /// Retrieve details and line items of a specific return transaction.
    /// </summary>
    [HttpGet("{id:int}")]
    [ProducesResponseType(typeof(ReturnDetailsDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ReturnDetailsDto>> GetDetails(int id)
    {
        var result = await Mediator.Send(new GetReturnDetailsQuery(id));
        return Ok(result);
    }

    /// <summary>
    /// Generate formatted thermal receipt for a return transaction.
    /// </summary>
    [HttpGet("{id:int}/receipt")]
    [ProducesResponseType(typeof(ReturnReceiptDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ReturnReceiptDto>> GetReceipt(int id)
    {
        var result = await Mediator.Send(new GetReturnReceiptQuery(id));
        return Ok(result);
    }
}
