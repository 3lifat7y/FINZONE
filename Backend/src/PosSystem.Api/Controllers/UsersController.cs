using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Features.Users.Commands.CreateUser;
using PosSystem.Application.Features.Users.Commands.DeleteUser;
using PosSystem.Application.Features.Users.Commands.ResetUserPassword;
using PosSystem.Application.Features.Users.Commands.ToggleUserStatus;
using PosSystem.Application.Features.Users.Commands.UpdateUser;
using PosSystem.Application.Features.Users.Commands.UpdateUserSections;
using PosSystem.Application.Features.Users.DTOs;
using PosSystem.Application.Features.Users.Queries.GetAvailableSections;
using PosSystem.Application.Features.Users.Queries.GetUserById;
using PosSystem.Application.Features.Users.Queries.GetUsers;
using PosSystem.Domain.Constants;

namespace PosSystem.Api.Controllers;

/// <summary>
/// Dedicated store owner/administrator endpoints for user identity management, status toggling,
/// credential resets, and coarse-grained sidebar section assignment.
/// </summary>
[Authorize(Policy = "Users.Manage")]
public class UsersController : ApiControllerBase
{
    /// <summary>
    /// Retrieve paginated and filtered list of users.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(UserListResponseDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<UserListResponseDto>> GetUsers(
        [FromQuery] string? searchTerm,
        [FromQuery] bool? isActive,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50)
    {
        var result = await Mediator.Send(new GetUsersQuery(searchTerm, isActive, page, pageSize));
        return Ok(result);
    }

    /// <summary>
    /// Retrieve available application sidebar sections metadata for assignment.
    /// </summary>
    [HttpGet("sections")]
    [ProducesResponseType(typeof(IReadOnlyList<SectionMetadataDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<SectionMetadataDto>>> GetSections()
    {
        var result = await Mediator.Send(new GetAvailableSectionsQuery());
        return Ok(result);
    }

    /// <summary>
    /// Retrieve single user details and assigned section permissions by user ID.
    /// </summary>
    [HttpGet("{id:int}")]
    [ProducesResponseType(typeof(UserSummaryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<UserSummaryDto>> GetUserById(int id)
    {
        var result = await Mediator.Send(new GetUserByIdQuery(id));
        return Ok(result);
    }

    /// <summary>
    /// Create a new operator account with unique mobile phone number, initial password, and section assignments.
    /// </summary>
    [HttpPost]
    [ProducesResponseType(typeof(UserSummaryDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<UserSummaryDto>> CreateUser([FromBody] CreateUserRequest request)
    {
        var command = new CreateUserCommand(
            request.FullName,
            request.PhoneNumber,
            request.Password,
            request.AssignedSections,
            request.Role ?? Roles.User,
            request.SalesVisibilityScope ?? SalesVisibilityScope.OwnSalesOnly);

        var result = await Mediator.Send(command);
        return CreatedAtAction(nameof(GetUserById), new { id = result.Id }, result);
    }

    /// <summary>
    /// Update user profile, phone number, optional password, assigned sections, and activation status.
    /// </summary>
    [HttpPut("{id:int}")]
    [ProducesResponseType(typeof(UserSummaryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<UserSummaryDto>> UpdateUser(int id, [FromBody] UpdateUserRequest request)
    {
        var result = await Mediator.Send(new UpdateUserCommand(
            id,
            request.FullName,
            request.PhoneNumber,
            request.NewPassword,
            request.AssignedSections,
            request.IsActive,
            request.SalesVisibilityScope));
        return Ok(result);
    }

    /// <summary>
    /// Toggle user active status (deactivate or reactivate).
    /// Prevents deactivating the last remaining active Admin user.
    /// </summary>
    [HttpPut("{id:int}/status")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ToggleStatus(int id, [FromBody] ToggleUserStatusRequest request)
    {
        await Mediator.Send(new ToggleUserStatusCommand(id, request.IsActive));
        return NoContent();
    }

    /// <summary>
    /// Administratively reset user password.
    /// </summary>
    [HttpPut("{id:int}/password")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ResetPassword(int id, [FromBody] ResetUserPasswordRequest request)
    {
        await Mediator.Send(new ResetUserPasswordCommand(id, request.NewPassword));
        return NoContent();
    }

    /// <summary>
    /// Update assigned sidebar sections for a user.
    /// Selecting a section confers all functional capabilities in that domain.
    /// </summary>
    [HttpPut("{id:int}/sections")]
    [ProducesResponseType(typeof(UserSummaryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<UserSummaryDto>> UpdateSections(int id, [FromBody] UpdateUserSectionsRequest request)
    {
        var result = await Mediator.Send(new UpdateUserSectionsCommand(id, request.Sections));
        return Ok(result);
    }

    /// <summary>
    /// Soft-delete an operator user account (retaining historical invoice creator references).
    /// </summary>
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteUser(int id)
    {
        await Mediator.Send(new DeleteUserCommand(id));
        return NoContent();
    }
}

public record CreateUserRequest(
    string FullName,
    string PhoneNumber,
    string Password,
    IReadOnlyList<string>? AssignedSections = null,
    string? Role = null,
    string? SalesVisibilityScope = null
);

public record UpdateUserRequest(
    string FullName,
    string PhoneNumber,
    string? NewPassword = null,
    IReadOnlyList<string>? AssignedSections = null,
    bool? IsActive = null,
    string? SalesVisibilityScope = null
);

public record ToggleUserStatusRequest(
    bool IsActive
);

public record ResetUserPasswordRequest(
    string NewPassword
);

public record UpdateUserSectionsRequest(
    IReadOnlyList<string> Sections
);
