using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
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
}
