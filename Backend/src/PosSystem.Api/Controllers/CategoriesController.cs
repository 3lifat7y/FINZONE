using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Features.Categories.Commands.CreateCategory;
using PosSystem.Application.Features.Categories.Commands.DeleteCategory;
using PosSystem.Application.Features.Categories.Commands.UpdateCategory;
using PosSystem.Application.Features.Categories.DTOs;
using PosSystem.Application.Features.Categories.Queries.GetCategories;
using PosSystem.Application.Features.Categories.Queries.GetCategoriesLookup;
using PosSystem.Application.Features.Categories.Queries.GetCategoryById;
using PosSystem.Application.Features.Common.DTOs;

namespace PosSystem.Api.Controllers;

/// <summary>
/// Management of product categories for Younes Perfumes & Cosmetics.
/// </summary>
[Authorize]
public class CategoriesController : ApiControllerBase
{
    /// <summary>
    /// Retrieve all active categories with optional search filtering.
    /// </summary>
    [HttpGet]
    [Authorize(Policy = "Section.Categories")]
    [ProducesResponseType(typeof(IReadOnlyList<CategoryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<CategoryDto>>> GetCategories([FromQuery] string? searchTerm)
    {
        var result = await Mediator.Send(new GetCategoriesQuery(searchTerm));
        return Ok(result);
    }

    /// <summary>
    /// Retrieve a single category by unique ID.
    /// </summary>
    [HttpGet("{id:int}")]
    [Authorize(Policy = "Section.Categories")]
    [ProducesResponseType(typeof(CategoryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<CategoryDto>> GetCategoryById(int id)
    {
        var result = await Mediator.Send(new GetCategoryByIdQuery(id));
        return Ok(result);
    }

    /// <summary>
    /// Lightweight lookup for dropdowns returning strictly active category IDs and Names.
    /// Accessible to categories, products, inventory, purchases, and sales.
    /// </summary>
    [HttpGet("lookup")]
    [Authorize(Policy = "Lookup.Categories")]
    [ProducesResponseType(typeof(IReadOnlyList<LookupDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<LookupDto>>> GetLookup()
    {
        var result = await Mediator.Send(new GetCategoriesLookupQuery());
        return Ok(result);
    }

    /// <summary>
    /// Create a new category.
    /// </summary>
    [HttpPost]
    [Authorize(Policy = "Manage.Categories")]
    [ProducesResponseType(typeof(CategoryDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<CategoryDto>> CreateCategory([FromBody] CreateCategoryCommand command)
    {
        var result = await Mediator.Send(command);
        return CreatedAtAction(nameof(GetCategoryById), new { id = result.Id }, result);
    }

    /// <summary>
    /// Update details of an existing category.
    /// </summary>
    [HttpPut("{id:int}")]
    [Authorize(Policy = "Section.Categories")]
    [ProducesResponseType(typeof(CategoryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<CategoryDto>> UpdateCategory(int id, [FromBody] UpdateCategoryRequest request)
    {
        var command = new UpdateCategoryCommand(id, request.Name, request.Description);
        var result = await Mediator.Send(command);
        return Ok(result);
    }

    /// <summary>
    /// Soft-delete a category.
    /// </summary>
    [HttpDelete("{id:int}")]
    [Authorize(Policy = "Section.Categories")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteCategory(int id)
    {
        await Mediator.Send(new DeleteCategoryCommand(id));
        return NoContent();
    }
}

public record UpdateCategoryRequest(string Name, string? Description = null);
