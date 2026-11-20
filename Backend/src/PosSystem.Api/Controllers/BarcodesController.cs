using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Features.Barcodes.DTOs;
using PosSystem.Application.Features.Barcodes.Queries.LookupBarcode;

namespace PosSystem.Api.Controllers;

/// <summary>
/// Barcode scanner lookup operations for Purchases and POS modules.
/// </summary>
[Authorize(Policy = "Section.Products")]
public class BarcodesController : ApiControllerBase
{
    /// <summary>
    /// Lookup product details by scanned barcode number.
    /// </summary>
    [HttpGet("lookup/{barcodeNumber}")]
    [ProducesResponseType(typeof(BarcodeLookupDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<BarcodeLookupDto>> LookupBarcode(string barcodeNumber)
    {
        var result = await Mediator.Send(new LookupBarcodeQuery(barcodeNumber));
        return Ok(result);
    }
}
