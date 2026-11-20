using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using PosSystem.Application.Features.Auth.Commands.ChangePassword;
using PosSystem.Application.Features.Auth.Commands.Login;
using PosSystem.Application.Features.Auth.Commands.PinLogin;
using PosSystem.Application.Features.Auth.Commands.UpdatePersonalProfile;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Application.Features.Auth.Queries.GetCurrentUser;

namespace PosSystem.Api.Controllers;

/// <summary>
/// Authoritative authentication endpoints supporting individual mobile phone & password credentials
/// as well as legacy shared PIN authentication.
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
}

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
