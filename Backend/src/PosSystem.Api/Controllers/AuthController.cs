using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using PosSystem.Application.Features.Auth.Commands.ChangePassword;
using PosSystem.Application.Features.Auth.Commands.ChangePersonalPin;
using PosSystem.Application.Features.Auth.Commands.EnrollPersonalPin;
using PosSystem.Application.Features.Auth.Commands.LockTerminal;
using PosSystem.Application.Features.Auth.Commands.Login;
using PosSystem.Application.Features.Auth.Commands.PinLogin;
using PosSystem.Application.Features.Auth.Commands.RecoverStoreSwitch;
using PosSystem.Application.Features.Auth.Commands.RevokeSession;
using PosSystem.Application.Features.Auth.Commands.RotateRefreshToken;
using PosSystem.Application.Features.Auth.Commands.SwitchActiveStore;
using PosSystem.Application.Features.Auth.Commands.UnlockTerminal;
using PosSystem.Application.Features.Auth.Commands.UnlockTerminalWithPassword;
using PosSystem.Application.Features.Auth.Commands.UpdatePersonalProfile;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Application.Features.Auth.Queries.GetCurrentUser;
using PosSystem.Application.Features.Auth.Queries.GetTerminalStatus;

namespace PosSystem.Api.Controllers;

/// <summary>
/// Authoritative authentication endpoints supporting individual mobile phone & password credentials,
/// multi-store switching, terminal session management, and personal PIN operations.
/// </summary>
[EnableRateLimiting("AuthRateLimit")]
public class AuthController : ApiControllerBase
{
    /// <summary>
    /// Authenticate using mobile phone number and password (or legacy PIN) and issue a signed JWT token with assigned section claims.
    /// </summary>
    [HttpPost("login")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(LoginResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<LoginResponseDto>> Login([FromBody] LoginRequest request)
    {
        if (!string.IsNullOrWhiteSpace(request.PhoneNumber) && !string.IsNullOrWhiteSpace(request.Password))
        {
            var result = await Mediator.Send(new LoginCommand(request.PhoneNumber, request.Password));
            return Ok(result);
        }

        var pin = request.Pin ?? (string.IsNullOrWhiteSpace(request.Password) ? request.PhoneNumber : null);
        if (!string.IsNullOrWhiteSpace(pin))
        {
            var result = await Mediator.Send(new PinLoginCommand(pin));
            return Ok(result);
        }

        return BadRequest(new ProblemDetails
        {
            Title = "Bad Request",
            Detail = "يرجى إدخال رقم الهاتف المحمول وكلمة المرور لتسجيل الدخول.",
            Status = StatusCodes.Status400BadRequest
        });
    }

    /// <summary>
    /// Legacy standalone PIN login endpoint (Excised per ADR-005). Returns 410 Gone.
    /// </summary>
    [HttpPost("pin-login")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status410Gone)]
    public IActionResult PinLoginDeprecated()
    {
        return StatusCode(StatusCodes.Status410Gone, new ProblemDetails
        {
            Title = "Endpoint Deprecated",
            Detail = "Standalone PIN login is deprecated per ADR-005. Please log in with Phone and Password, and use terminal unlock.",
            Status = StatusCodes.Status410Gone
        });
    }

    /// <summary>
    /// Switch active store session to a target tenant with durable idempotency.
    /// </summary>
    [HttpPost("switch-store")]
    [Authorize]
    [ProducesResponseType(typeof(SwitchStoreResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<SwitchStoreResponseDto>> SwitchStore([FromBody] SwitchStoreRequest request)
    {
        var result = await Mediator.Send(new SwitchActiveStoreCommand(
            request.OperationId,
            request.TargetTenantId,
            request.RecoveryChallenge,
            request.DeviceId));
        return Ok(result);
    }

    /// <summary>
    /// Recover session tokens after a network disconnect during store switching.
    /// </summary>
    [HttpPost("switch-store/recover")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(RecoverStoreSwitchResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<RecoverStoreSwitchResponseDto>> RecoverStoreSwitch([FromBody] RecoverStoreSwitchRequest request)
    {
        var result = await Mediator.Send(new RecoverStoreSwitchCommand(
            request.OperationId,
            request.RecoveryChallenge));
        return Ok(result);
    }

    /// <summary>
    /// Enroll personal 4-digit PIN for store membership.
    /// </summary>
    [HttpPost("enroll-pin")]
    [Authorize]
    [ProducesResponseType(typeof(EnrollPersonalPinResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<EnrollPersonalPinResponseDto>> EnrollPin([FromBody] EnrollPersonalPinRequest request)
    {
        var result = await Mediator.Send(new EnrollPersonalPinCommand(request.MembershipId, request.Pin));
        return Ok(result);
    }

    /// <summary>
    /// Retrieve authoritative terminal session status, operator identity, active store, and lock state.
    /// </summary>
    [HttpGet("terminal-status")]
    [Authorize]
    [ProducesResponseType(typeof(TerminalStatusDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<TerminalStatusDto>> GetTerminalStatus([FromQuery] bool lockOnCheck = false)
    {
        var result = await Mediator.Send(new GetTerminalStatusQuery(lockOnCheck));
        return Ok(result);
    }

    /// <summary>
    /// Lock terminal session for operator absence or break.
    /// </summary>
    [HttpPost("lock-terminal")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> LockTerminal([FromBody] LockTerminalRequest request)
    {
        await Mediator.Send(new LockTerminalCommand(request.SessionId));
        return NoContent();
    }

    /// <summary>
    /// Unlock locked terminal session using operator's personal 4-digit PIN.
    /// </summary>
    [HttpPost("unlock-terminal")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> UnlockTerminal([FromBody] UnlockTerminalRequest request)
    {
        await Mediator.Send(new UnlockTerminalCommand(request.SessionId, request.Pin));
        return NoContent();
    }

    /// <summary>
    /// Unlock locked terminal session using operator's primary password.
    /// </summary>
    [HttpPost("unlock-terminal-with-password")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> UnlockTerminalWithPassword([FromBody] UnlockTerminalWithPasswordRequest request)
    {
        await Mediator.Send(new UnlockTerminalWithPasswordCommand(request.SessionId, request.Password));
        return NoContent();
    }

    /// <summary>
    /// Revoke and terminate a terminal session.
    /// </summary>
    [HttpPost("revoke-session")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> RevokeSession([FromBody] RevokeSessionRequest request)
    {
        await Mediator.Send(new RevokeSessionCommand(request.SessionId, request.Reason));
        return NoContent();
    }

    /// <summary>
    /// Refresh session JWT using single-use refresh token with automatic replay detection.
    /// </summary>
    [HttpPost("refresh-token")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(RotateRefreshTokenResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<RotateRefreshTokenResponseDto>> RefreshToken([FromBody] RefreshTokenRequest request)
    {
        var result = await Mediator.Send(new RotateRefreshTokenCommand(request.RefreshToken));
        return Ok(result);
    }

    /// <summary>
    /// Get details and active section permissions of current authenticated session.
    /// </summary>
    [HttpGet("me")]
    [Authorize]
    [ProducesResponseType(typeof(UserProfileDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<UserProfileDto>> GetCurrentUser()
    {
        var result = await Mediator.Send(new GetCurrentUserQuery());
        return Ok(result);
    }

    /// <summary>
    /// Update personal profile details (full name, phone number, and optional new password) for current authenticated user.
    /// </summary>
    [HttpPut("profile")]
    [Authorize]
    [ProducesResponseType(typeof(UserProfileDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<UserProfileDto>> UpdateProfile([FromBody] UpdatePersonalProfileRequest request)
    {
        var result = await Mediator.Send(new UpdatePersonalProfileCommand(request.FullName, request.PhoneNumber, request.NewPassword));
        return Ok(result);
    }

    /// <summary>
    /// Change password for current authenticated user.
    /// </summary>
    [HttpPost("change-password")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordCommand command)
    {
        await Mediator.Send(command);
        return NoContent();
    }

    /// <summary>
    /// Change personal 4-digit PIN for authenticated user's store membership.
    /// </summary>
    [HttpPost("change-pin")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> ChangePersonalPin([FromBody] ChangePersonalPinRequest request)
    {
        await Mediator.Send(new ChangePersonalPinCommand(request.CurrentPin, request.NewPin, request.ConfirmNewPin));
        return NoContent();
    }
}

public record ChangePersonalPinRequest(
    string CurrentPin,
    string NewPin,
    string ConfirmNewPin
);

public record SwitchStoreRequest(
    Guid OperationId,
    Guid TargetTenantId,
    string RecoveryChallenge,
    string? DeviceId = null
);

public record RecoverStoreSwitchRequest(
    Guid OperationId,
    string RecoveryChallenge
);

public record EnrollPersonalPinRequest(
    Guid MembershipId,
    string Pin
);

public record LockTerminalRequest(
    Guid SessionId
);

public record UnlockTerminalRequest(
    Guid SessionId,
    string Pin
);

public record UnlockTerminalWithPasswordRequest(
    Guid SessionId,
    string Password
);

public record RevokeSessionRequest(
    Guid SessionId,
    string Reason
);

public record RefreshTokenRequest(
    string RefreshToken
);

/// <summary>
/// Login request accepting either phone number & password or legacy PIN.
/// </summary>
public record LoginRequest
{
    public string? PhoneNumber { get; init; }
    public string? Password { get; init; }
    public string? Pin { get; init; }

    public LoginRequest() { }

    public LoginRequest(string pin)
    {
        Pin = pin;
    }

    public LoginRequest(string phoneNumber, string password)
    {
        PhoneNumber = phoneNumber;
        Password = password;
    }
}
