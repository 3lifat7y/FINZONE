using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Features.Auth.Commands.ChangeSharedPin;
using PosSystem.Application.Features.Settings.Commands;
using PosSystem.Application.Features.Settings.DTOs;
using PosSystem.Application.Features.Settings.Queries;

namespace PosSystem.Api.Controllers;

/// <summary>
/// Operational settings endpoints including secure shared System PIN management
/// and configurable inactivity auto-lock timeout.
/// </summary>
[Authorize(Policy = "Section.Settings")]
[Route("api/v1/[controller]")]
public class SettingsController : ApiControllerBase
{
    /// <summary>
    /// Update the shared system numeric PIN for POS access.
    /// Current PIN is mandatory and verified against stored hash before replacing.
    /// </summary>
    [HttpPut("pin")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> ChangePin([FromBody] ChangePinRequest request)
    {
        await Mediator.Send(new ChangeSharedPinCommand(request.CurrentPin, request.NewPin));
        return NoContent();
    }

    /// <summary>
    /// Retrieve the configured inactivity auto-lock duration in minutes.
    /// </summary>
    [HttpGet("auto-lock")]
    [Authorize]
    [ProducesResponseType(typeof(AutoLockSettingDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<AutoLockSettingDto>> GetAutoLockSetting()
    {
        var result = await Mediator.Send(new GetAutoLockSettingQuery());
        return Ok(result);
    }

    /// <summary>
    /// Update the configured inactivity auto-lock duration in minutes.
    /// Valid range: 1 to 180 minutes.
    /// </summary>
    [HttpPut("auto-lock")]
    [Authorize]
    [ProducesResponseType(typeof(AutoLockSettingDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<AutoLockSettingDto>> UpdateAutoLockSetting([FromBody] UpdateAutoLockSettingRequest request)
    {
        var result = await Mediator.Send(new UpdateAutoLockSettingCommand(request.AutoLockTimeoutMinutes));
        return Ok(result);
    }

    /// <summary>
    /// Retrieve the active store's currency and timezone preferences.
    /// </summary>
    [HttpGet("store-preferences")]
    [Authorize]
    [ProducesResponseType(typeof(StorePreferencesDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<StorePreferencesDto>> GetStorePreferences()
    {
        var result = await Mediator.Send(new GetStorePreferencesQuery());
        return Ok(result);
    }

    /// <summary>
    /// Update the active store's currency and timezone preferences.
    /// </summary>
    [HttpPut("store-preferences")]
    [ProducesResponseType(typeof(StorePreferencesDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<StorePreferencesDto>> UpdateStorePreferences([FromBody] UpdateStorePreferencesRequest request)
    {
        var result = await Mediator.Send(new UpdateStorePreferencesCommand(request.Currency, request.Timezone));
        return Ok(result);
    }
}

/// <summary>
/// Request payload to update the shared System PIN.
/// </summary>
public record ChangePinRequest(string CurrentPin, string NewPin);
