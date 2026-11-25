using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Features.Industry.PromotionsAndVariants;

namespace PosSystem.Api.Controllers;

[Authorize(Policy = "Section.Sales")]
[Route("api/v1/promotions")]
public class PromotionsController : ApiControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<PromotionRuleDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PromotionRuleDto>>> GetPromotions([FromQuery] bool activeOnly = false)
    {
        return Ok(await Mediator.Send(new GetPromotionRulesQuery(activeOnly)));
    }

    [HttpPost]
    [ProducesResponseType(typeof(PromotionRuleDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<PromotionRuleDto>> CreatePromotion([FromBody] CreatePromotionRuleCommand command)
    {
        return Ok(await Mediator.Send(command));
    }

    [HttpPatch("{id:int}/toggle")]
    [ProducesResponseType(typeof(PromotionRuleDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<PromotionRuleDto>> TogglePromotion(int id, [FromBody] TogglePromotionRequest request)
    {
        return Ok(await Mediator.Send(new TogglePromotionRuleCommand(id, request.IsActive)));
    }

    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DeletePromotion(int id)
    {
        await Mediator.Send(new DeletePromotionRuleCommand(id));
        return NoContent();
    }
}

public record TogglePromotionRequest(bool IsActive);
