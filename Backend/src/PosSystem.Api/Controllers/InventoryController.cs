using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Features.Inventory.DTOs;
using PosSystem.Application.Features.Inventory.Queries.GetInventoryList;
using PosSystem.Application.Features.Inventory.Queries.GetStockByProductId;

namespace PosSystem.Api.Controllers;

/// <summary>
/// Physical stock level monitoring and multi-criteria inventory querying.
/// </summary>
[Authorize]
public class InventoryController : ApiControllerBase
{
    /// <summary>
    /// Retrieve physical inventory items with optional multi-criteria filtering.
    /// Excludes unreceived products (Decision 11).
    /// </summary>
    [HttpGet]
    [Authorize(Policy = "Section.Inventory")]
    [ProducesResponseType(typeof(IReadOnlyList<InventoryItemDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<InventoryItemDto>>> GetInventory(
        [FromQuery] string? barcode,
        [FromQuery] string? productName,
        [FromQuery] int? categoryId,
        [FromQuery] int? supplierId)
    {
        var result = await Mediator.Send(new GetInventoryListQuery(barcode, productName, categoryId, supplierId));
        return Ok(result);
    }

    /// <summary>
    /// Retrieve available stock level for a specific product ID.
    /// Returns 404 Not Found if the product has not yet been received in a purchase invoice (Decision 11).
    /// </summary>
    [HttpGet("by-product/{productId:int}")]
    [Authorize(Policy = "Query.ProductStock")]
    [ProducesResponseType(typeof(ProductStockDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ProductStockDto>> GetStockByProductId(int productId)
    {
        var result = await Mediator.Send(new GetStockByProductIdQuery(productId));
        return Ok(result);
    }
}
