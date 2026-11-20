using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace PosSystem.Api.Controllers;

/// <summary>
/// Health check and operational status endpoint.
/// </summary>
[ApiController]
public class HealthController : ControllerBase
{
    [HttpGet("/api/health")]
    [HttpGet("/api/v1/health")]
    [HttpGet("/health")]
    [AllowAnonymous]
    public IActionResult GetHealth()
    {
        return Ok(new
        {
            status = "Healthy",
            framework = ".NET 10.0",
            timestamp = DateTime.UtcNow,
            version = "1.0.0"
        });
    }
}
