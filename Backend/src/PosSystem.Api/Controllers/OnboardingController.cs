using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Onboarding.Commands.RegisterTenant;
using PosSystem.Application.Features.Onboarding.Commands.RequestOtp;
using PosSystem.Application.Features.Onboarding.Commands.VerifyOtp;
using PosSystem.Application.Features.Onboarding.Models;
using PosSystem.Application.Features.Onboarding.Queries.GetOnboardingIndustries;
using PosSystem.Application.Features.Onboarding.Queries.GetOnboardingPlans;
using PosSystem.Application.Features.Onboarding.Queries.GetOnboardingServices;

namespace PosSystem.Api.Controllers;

[ApiController]
[AllowAnonymous]
[Route("api/onboarding")]
[Route("api/v1/onboarding")]
public class OnboardingController : ApiControllerBase
{
    public record RequestOtpDto(string PhoneNumber);
    public record VerifyOtpDto(string PhoneNumber, string Code);

    /// <summary>
    /// Step 1: Returns available commercial platform services (POS active, others coming soon).
    /// </summary>
    [HttpGet("services")]
    [ProducesResponseType(typeof(IReadOnlyList<ServiceCatalogDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<ServiceCatalogDto>>> GetServices(CancellationToken ct)
    {
        var result = await Mediator.Send(new GetOnboardingServicesQuery(), ct);
        return Ok(result);
    }

    /// <summary>
    /// Steps 2 & 3: Returns active industries and their subtypes with capabilities and configurations.
    /// </summary>
    [HttpGet("industries")]
    [ProducesResponseType(typeof(IReadOnlyList<IndustryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<IndustryDto>>> GetIndustries(CancellationToken ct)
    {
        var result = await Mediator.Send(new GetOnboardingIndustriesQuery(), ct);
        return Ok(result);
    }

    /// <summary>
    /// Step 4: Returns platform subscription plans available for 14-day free trial registration.
    /// </summary>
    [HttpGet("plans")]
    [ProducesResponseType(typeof(IReadOnlyList<OnboardingPlanDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<OnboardingPlanDto>>> GetPlans(CancellationToken ct)
    {
        var result = await Mediator.Send(new GetOnboardingPlansQuery(), ct);
        return Ok(result);
    }

    /// <summary>
    /// Step 5: Requests a 6-digit phone verification code. Protected by anti-enumeration and rate-limiting.
    /// </summary>
    [HttpPost("request-otp")]
    [ProducesResponseType(typeof(OtpRequestResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(OtpRequestResultDto), StatusCodes.Status429TooManyRequests)]
    public async Task<ActionResult<OtpRequestResultDto>> RequestOtp([FromBody] RequestOtpDto dto, CancellationToken ct)
    {
        var clientIp = HttpContext.Request.Headers["X-Forwarded-For"].FirstOrDefault()
            ?? HttpContext.Connection.RemoteIpAddress?.ToString();

        var result = await Mediator.Send(new RequestOtpCommand(dto.PhoneNumber, clientIp), ct);

        if (!result.Success && result.ErrorCode is "OTP_COOLDOWN_ACTIVE" or "OTP_RATE_LIMIT_EXCEEDED")
        {
            return StatusCode(StatusCodes.Status429TooManyRequests, result);
        }

        return Ok(result);
    }

    /// <summary>
    /// Step 5: Verifies the entered 6-digit code, burns it, and reveals account detection with verification token.
    /// </summary>
    [HttpPost("verify-otp")]
    [ProducesResponseType(typeof(OtpVerificationResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(OtpVerificationResultDto), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<OtpVerificationResultDto>> VerifyOtp([FromBody] VerifyOtpDto dto, CancellationToken ct)
    {
        var result = await Mediator.Send(new VerifyOtpCommand(dto.PhoneNumber, dto.Code), ct);
        if (!result.Success)
        {
            return BadRequest(result);
        }

        return Ok(result);
    }

    /// <summary>
    /// Step 7: Atomically provisions merchant identity, store, membership, counters, and 14-day trial.
    /// </summary>
    [HttpPost("register")]
    [ProducesResponseType(typeof(TenantProvisioningResultDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<TenantProvisioningResultDto>> Register([FromBody] RegisterTenantCommand command, CancellationToken ct)
    {
        var result = await Mediator.Send(command, ct);
        return StatusCode(StatusCodes.Status201Created, result);
    }
}
