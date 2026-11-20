using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Pos.Queries.GetSimpleReceipt;
using PosSystem.Application.Features.Sales.DTOs;
using PosSystem.Application.Features.Sales.Queries.GetSalesInvoiceDetails;
using PosSystem.Application.Features.Sales.Queries.GetSalesInvoices;
using PosSystem.Application.Features.Sales.Queries.GetSalesReport;

namespace PosSystem.Api.Controllers;

/// <summary>
/// Historical sales review, period analytics, and receipt reprinting for Younes Perfumes & Cosmetics.
/// </summary>
[Authorize(Policy = "Section.Sales")]
public class SalesController : ApiControllerBase
{
    /// <summary>
    /// Retrieve completed sales invoices filtered by chronological intervals in Cairo local time.
    /// Supports daily, weekly, monthly, and custom periods.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(SalesInvoicesListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<SalesInvoicesListResponse>> GetSales(
        [FromQuery] string? period = "daily",
        [FromQuery] string? date = null,
        [FromQuery] string? startDate = null,
        [FromQuery] string? endDate = null,
        [FromQuery] int? year = null,
        [FromQuery] int? month = null,
        [FromQuery] string? invoiceNumber = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var query = new GetSalesInvoicesQuery(period, date, startDate, endDate, year, month, invoiceNumber, page, pageSize);
        var result = await Mediator.Send(query);
        return Ok(result);
    }

    /// <summary>
    /// Retrieve comprehensive printable sales and profit report bounded by Cairo calendar periods.
    /// Excludes drafts and cancelled sales, calculates frozen historical profits, collected tenders, and outstanding balances.
    /// </summary>
    [HttpGet("report")]
    [ProducesResponseType(typeof(SalesReportDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<SalesReportDto>> GetSalesReport(
        [FromQuery] string? period = "daily",
        [FromQuery] string? date = null,
        [FromQuery] string? startDate = null,
        [FromQuery] string? endDate = null,
        [FromQuery] int? year = null,
        [FromQuery] int? month = null)
    {
        var query = new GetSalesReportQuery(period, date, startDate, endDate, year, month);
        var result = await Mediator.Send(query);
        return Ok(result);
    }

    /// <summary>
    /// Retrieve detailed line items of a completed sales invoice with frozen product snapshots.
    /// </summary>
    [HttpGet("{id:int}/details")]
    [ProducesResponseType(typeof(SalesInvoiceDetailsDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<SalesInvoiceDetailsDto>> GetDetails(int id)
    {
        var result = await Mediator.Send(new GetSalesInvoiceDetailsQuery(id));
        return Ok(result);
    }

    /// <summary>
    /// Reprint simple thermal sales receipt containing strictly the 9 approved items (Decision 07).
    /// </summary>
    [HttpGet("{id:int}/print")]
    [ProducesResponseType(typeof(SimpleSalesReceiptDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<SimpleSalesReceiptDto>> PrintReceipt(int id)
    {
        var result = await Mediator.Send(new GetSimpleReceiptQuery(id));
        return Ok(result);
    }
}
