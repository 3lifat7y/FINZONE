using MediatR;
using Microsoft.AspNetCore.Mvc;

namespace PosSystem.Api.Controllers;

/// <summary>
/// Base API controller providing access to MediatR and uniform route prefixes.
/// </summary>
[ApiController]
[Route("api/v1/[controller]")]
public abstract class ApiControllerBase : ControllerBase
{
    private ISender? _mediator;

    protected ISender Mediator => _mediator ??= HttpContext.RequestServices.GetRequiredService<ISender>();
}
