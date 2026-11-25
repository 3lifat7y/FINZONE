using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Features.Industry.Restaurant;

namespace PosSystem.Api.Controllers;

[Authorize]
[Route("api/v1/restaurant")]
public class RestaurantController : ApiControllerBase
{
    [HttpGet("tables")]
    [Authorize(Policy = "Section.Sales")]
    [ProducesResponseType(typeof(IReadOnlyList<RestaurantTableDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<RestaurantTableDto>>> GetTables()
    {
        return Ok(await Mediator.Send(new GetRestaurantTablesQuery()));
    }

    [HttpPost("tables")]
    [Authorize(Policy = "Section.Sales")]
    [ProducesResponseType(typeof(RestaurantTableDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<RestaurantTableDto>> UpsertTable([FromBody] UpsertRestaurantTableCommand command)
    {
        return Ok(await Mediator.Send(command));
    }

    [HttpDelete("tables/{id:int}")]
    [Authorize(Policy = "Section.Sales")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DeleteTable(int id)
    {
        await Mediator.Send(new DeleteRestaurantTableCommand(id));
        return NoContent();
    }

    [HttpGet("kds")]
    [Authorize(Policy = "Section.Sales")]
    [ProducesResponseType(typeof(IReadOnlyList<KitchenOrderTicketDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<KitchenOrderTicketDto>>> GetKitchenOrders([FromQuery] string? status = null)
    {
        return Ok(await Mediator.Send(new GetKitchenOrdersQuery(status)));
    }

    [HttpPost("kds")]
    [Authorize(Policy = "Section.Sales")]
    [ProducesResponseType(typeof(KitchenOrderTicketDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<KitchenOrderTicketDto>> CreateKitchenOrder([FromBody] CreateKitchenOrderTicketCommand command)
    {
        var result = await Mediator.Send(command);
        return Ok(result);
    }

    [HttpPatch("kds/{id:int}/status")]
    [Authorize(Policy = "Section.Sales")]
    [ProducesResponseType(typeof(KitchenOrderTicketDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<KitchenOrderTicketDto>> UpdateKitchenOrderStatus(int id, [FromBody] UpdateKdsStatusRequest request)
    {
        return Ok(await Mediator.Send(new UpdateKitchenOrderStatusCommand(id, request.Status)));
    }

    [HttpGet("modifiers")]
    [Authorize(Policy = "Query.Products")]
    [ProducesResponseType(typeof(IReadOnlyList<RestaurantModifierGroupDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<RestaurantModifierGroupDto>>> GetModifierGroups([FromQuery] bool activeOnly = false)
    {
        return Ok(await Mediator.Send(new GetRestaurantModifierGroupsQuery(activeOnly)));
    }

    [HttpPost("modifiers")]
    [Authorize(Policy = "Section.Products")]
    [ProducesResponseType(typeof(RestaurantModifierGroupDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<RestaurantModifierGroupDto>> UpsertModifierGroup([FromBody] UpsertRestaurantModifierGroupCommand command)
    {
        return Ok(await Mediator.Send(command));
    }

    [HttpDelete("modifiers/{id:int}")]
    [Authorize(Policy = "Section.Products")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DeleteModifierGroup(int id)
    {
        await Mediator.Send(new DeleteRestaurantModifierGroupCommand(id));
        return NoContent();
    }

    [HttpPost("modifiers/seed-defaults")]
    [Authorize(Policy = "Section.Products")]
    [ProducesResponseType(typeof(IReadOnlyList<RestaurantModifierGroupDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<RestaurantModifierGroupDto>>> SeedDefaultModifierGroups()
    {
        return Ok(await Mediator.Send(new SeedDefaultRestaurantModifierGroupsCommand()));
    }
}

public record UpdateKdsStatusRequest(string Status);
