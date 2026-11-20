using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Api.Controllers;

/// <summary>
/// Silent Printing and QZ Tray Cryptographic Security Controller.
/// Serves public signing certificates and signs QZ Tray WebSocket messages with private keys.
/// </summary>
[Route("api/v1/[controller]")]
public class PrintingController : ApiControllerBase
{
    private readonly IQzTraySigningService _signingService;

    public PrintingController(IQzTraySigningService signingService)
    {
        _signingService = signingService;
    }

    /// <summary>
    /// Retrieve the public X.509 certificate for QZ Tray signature verification.
    /// Publicly accessible to allow browser client handshake.
    /// </summary>
    [HttpGet("certificate")]
    [AllowAnonymous]
    [Produces("text/plain", "application/json")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public IActionResult GetCertificate()
    {
        var pem = _signingService.GetPublicCertificatePem();
        return Content(pem, "text/plain", Encoding.UTF8);
    }

    /// <summary>
    /// Cryptographically sign a QZ Tray print job request using the server private key (SHA-512).
    /// Requires authenticated session to ensure only authorized POS cashiers can sign jobs.
    /// </summary>
    [HttpPost("sign")]
    [Authorize]
    [ProducesResponseType(typeof(QzSignResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public ActionResult<QzSignResponse> SignMessage([FromBody] QzSignRequest request)
    {
        if (request == null || string.IsNullOrWhiteSpace(request.ToSign))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Invalid signing request",
                Detail = "The 'toSign' string payload cannot be null or empty.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        try
        {
            var signature = _signingService.SignData(request.ToSign);
            return Ok(new QzSignResponse(signature));
        }
        catch (Exception ex)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Cryptographic signing failure",
                Detail = ex.Message,
                Status = StatusCodes.Status400BadRequest
            });
        }
    }
}

/// <summary>
/// QZ Tray signing request contract.
/// </summary>
public record QzSignRequest(string ToSign);

/// <summary>
/// QZ Tray signing response contract.
/// </summary>
public record QzSignResponse(string Signature);
