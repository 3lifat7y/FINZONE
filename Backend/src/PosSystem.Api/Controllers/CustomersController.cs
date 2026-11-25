using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Features.Customers.Commands.AdjustCustomerBalance;
using PosSystem.Application.Features.Customers.Commands.CreateCustomer;
using PosSystem.Application.Features.Customers.Commands.DeleteCustomer;
using PosSystem.Application.Features.Customers.Commands.UpdateCustomer;
using PosSystem.Application.Features.Customers.DTOs;
using PosSystem.Application.Features.Customers.Queries.GetCustomerBalanceHistory;
using PosSystem.Application.Features.Customers.Queries.GetCustomerById;
using PosSystem.Application.Features.Customers.Queries.GetCustomers;
using PosSystem.Application.Features.Customers.Queries.LookupCustomers;

namespace PosSystem.Api.Controllers;

/// <summary>
/// Management of customers and independent account balances for FINZONE POS.
/// </summary>
[Authorize(Policy = "Section.Customers")]
public class CustomersController : ApiControllerBase
{
    /// <summary>
    /// Retrieve all active customers with optional search filtering by name or phone.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<CustomerDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<CustomerDto>>> GetCustomers([FromQuery] string? searchTerm)
    {
        var result = await Mediator.Send(new GetCustomersQuery(searchTerm));
        return Ok(result);
    }

    /// <summary>
    /// Retrieve customer details by unique customer ID.
    /// </summary>
    [HttpGet("{id:int}")]
    [ProducesResponseType(typeof(CustomerDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<CustomerDto>> GetCustomerById(int id)
    {
        var result = await Mediator.Send(new GetCustomerByIdQuery(id));
        return Ok(result);
    }

    /// <summary>
    /// Fast customer lookup for cashier checkout autocomplete search.
    /// </summary>
    [HttpGet("lookup")]
    [ProducesResponseType(typeof(IReadOnlyList<CustomerLookupDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<CustomerLookupDto>>> LookupCustomers([FromQuery] string? query)
    {
        var result = await Mediator.Send(new LookupCustomersQuery(query));
        return Ok(result);
    }

    /// <summary>
    /// Retrieve audit history of manual balance adjustments for a specific customer.
    /// </summary>
    [HttpGet("{id:int}/balance-history")]
    [ProducesResponseType(typeof(IReadOnlyList<CustomerBalanceAdjustmentDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<IReadOnlyList<CustomerBalanceAdjustmentDto>>> GetCustomerBalanceHistory(int id)
    {
        var result = await Mediator.Send(new GetCustomerBalanceHistoryQuery(id));
        return Ok(result);
    }

    /// <summary>
    /// Create a new customer with optional initial balance.
    /// </summary>
    [HttpPost]
    [ProducesResponseType(typeof(CustomerDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<CustomerDto>> CreateCustomer([FromBody] CreateCustomerCommand command)
    {
        var result = await Mediator.Send(command);
        return CreatedAtAction(nameof(GetCustomerById), new { id = result.Id }, result);
    }

    /// <summary>
    /// Update an existing customer's contact details.
    /// </summary>
    [HttpPut("{id:int}")]
    [ProducesResponseType(typeof(CustomerDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<CustomerDto>> UpdateCustomer(int id, [FromBody] UpdateCustomerRequest request)
    {
        var command = new UpdateCustomerCommand(
            id,
            request.Name,
            request.PhoneNumber,
            request.Allergies,
            request.ChronicConditions,
            request.InsuranceProvider,
            request.DiscountRate);
        var result = await Mediator.Send(command);
        return Ok(result);
    }

    /// <summary>
    /// Soft-delete an existing customer.
    /// </summary>
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteCustomer(int id)
    {
        await Mediator.Send(new DeleteCustomerCommand(id));
        return NoContent();
    }

    /// <summary>
    /// Decision 08: Perform an explicit manual balance adjustment with mandatory reason audit trail.
    /// </summary>
    [HttpPost("{id:int}/balance-adjustment")]
    [ProducesResponseType(typeof(CustomerBalanceAdjustmentDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<CustomerBalanceAdjustmentDto>> AdjustCustomerBalance(int id, [FromBody] AdjustCustomerBalanceRequest request)
    {
        var command = new AdjustCustomerBalanceCommand(id, request.AdjustmentAmount, request.Reason);
        var result = await Mediator.Send(command);
        return Ok(result);
    }
}

public record UpdateCustomerRequest(
    string Name,
    string PhoneNumber,
    string? Allergies = null,
    string? ChronicConditions = null,
    string? InsuranceProvider = null,
    decimal? DiscountRate = null);
public record AdjustCustomerBalanceRequest(decimal AdjustmentAmount, string Reason);
