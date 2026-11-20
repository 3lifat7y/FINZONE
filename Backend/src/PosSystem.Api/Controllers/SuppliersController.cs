using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Features.Common.DTOs;
using PosSystem.Application.Features.Suppliers.Commands.CreateSupplier;
using PosSystem.Application.Features.Suppliers.Commands.DeleteSupplier;
using PosSystem.Application.Features.Suppliers.Commands.UpdateSupplier;
using PosSystem.Application.Features.Suppliers.DTOs;
using PosSystem.Application.Features.Suppliers.Queries.GetSupplierById;
using PosSystem.Application.Features.Suppliers.Queries.GetSuppliers;
using PosSystem.Application.Features.Suppliers.Queries.GetSuppliersLookup;

namespace PosSystem.Api.Controllers;

/// <summary>
/// Management of suppliers/vendors for Younes Perfumes & Cosmetics.
/// </summary>
[Authorize]
public class SuppliersController : ApiControllerBase
{
    /// <summary>
    /// Retrieve all active suppliers with optional search filtering.
    /// </summary>
    [HttpGet]
    [Authorize(Policy = "Section.Suppliers")]
    [ProducesResponseType(typeof(IReadOnlyList<SupplierDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<SupplierDto>>> GetSuppliers([FromQuery] string? searchTerm)
    {
        var result = await Mediator.Send(new GetSuppliersQuery(searchTerm));
        return Ok(result);
    }

    /// <summary>
    /// Retrieve a single supplier by unique ID.
    /// </summary>
    [HttpGet("{id:int}")]
    [Authorize(Policy = "Section.Suppliers")]
    [ProducesResponseType(typeof(SupplierDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<SupplierDto>> GetSupplierById(int id)
    {
        var result = await Mediator.Send(new GetSupplierByIdQuery(id));
        return Ok(result);
    }

    /// <summary>
    /// Lightweight lookup for dropdowns returning strictly active supplier IDs and Names.
    /// Accessible to purchases, suppliers, products, inventory, and sales.
    /// </summary>
    [HttpGet("lookup")]
    [Authorize(Policy = "Lookup.Suppliers")]
    [ProducesResponseType(typeof(IReadOnlyList<LookupDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<LookupDto>>> GetLookup()
    {
        var result = await Mediator.Send(new GetSuppliersLookupQuery());
        return Ok(result);
    }

    /// <summary>
    /// Create a new supplier.
    /// </summary>
    [HttpPost]
    [Authorize(Policy = "Manage.Suppliers")]
    [ProducesResponseType(typeof(SupplierDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<SupplierDto>> CreateSupplier([FromBody] CreateSupplierCommand command)
    {
        var result = await Mediator.Send(command);
        return CreatedAtAction(nameof(GetSupplierById), new { id = result.Id }, result);
    }

    /// <summary>
    /// Update details of an existing supplier.
    /// </summary>
    [HttpPut("{id:int}")]
    [Authorize(Policy = "Section.Suppliers")]
    [ProducesResponseType(typeof(SupplierDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<SupplierDto>> UpdateSupplier(int id, [FromBody] UpdateSupplierRequest request)
    {
        var command = new UpdateSupplierCommand(id, request.Name, request.ContactPerson, request.PhoneNumber, request.Address);
        var result = await Mediator.Send(command);
        return Ok(result);
    }

    /// <summary>
    /// Soft-delete a supplier.
    /// </summary>
    [HttpDelete("{id:int}")]
    [Authorize(Policy = "Section.Suppliers")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteSupplier(int id)
    {
        await Mediator.Send(new DeleteSupplierCommand(id));
        return NoContent();
    }
}

public record UpdateSupplierRequest(string Name, string? ContactPerson = null, string? PhoneNumber = null, string? Address = null);
