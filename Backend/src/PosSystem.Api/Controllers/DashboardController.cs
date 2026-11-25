using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Features.Dashboard.Queries.GetLowStockAlerts;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Application.Features.Pos.Queries.GetDailySummary;

namespace PosSystem.Api.Controllers;

/// <summary>
/// Store analytics and cashier dashboard bounded by Cairo local calendar time.
/// </summary>
[Authorize(Policy = "Section.Dashboard")]
public class DashboardController : ApiControllerBase
{
    /// <summary>
    /// Retrieve daily sales, tenders, and invoice metrics for today in Cairo local time.
    /// </summary>
    [HttpGet("daily-summary")]
    [ProducesResponseType(typeof(DailySalesSummaryDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<DailySalesSummaryDto>> GetDailySummary()
    {
        var result = await Mediator.Send(new GetDailySummaryQuery());
        return Ok(result);
    }

    /// <summary>
    /// Retrieve low-stock inventory items matching or below the specified threshold (DEC-07-04).
    /// </summary>
    [HttpGet("low-stock")]
    [ProducesResponseType(typeof(IReadOnlyList<LowStockAlertItemDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<LowStockAlertItemDto>>> GetLowStockAlerts([FromQuery] int threshold = 5)
    {
        var result = await Mediator.Send(new GetLowStockAlertsQuery(threshold));
        return Ok(result);
    }
}
