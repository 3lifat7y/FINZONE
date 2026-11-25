using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Features.Barcodes.Commands.GenerateProductBarcode;
using PosSystem.Application.Features.Barcodes.Commands.RegisterManualProductBarcode;
using PosSystem.Application.Features.Barcodes.DTOs;
using PosSystem.Application.Features.Barcodes.Queries.GetProductBarcodeLabel;
using PosSystem.Application.Features.Industry.PromotionsAndVariants;
using PosSystem.Application.Features.Products.Commands.CreateProduct;
using PosSystem.Application.Features.Products.Commands.DeleteProduct;
using PosSystem.Application.Features.Products.Commands.UpdateProduct;
using PosSystem.Application.Features.Products.DTOs;
using PosSystem.Application.Features.Products.Queries.GetProductById;
using PosSystem.Application.Features.Products.Queries.GetProducts;

namespace PosSystem.Api.Controllers;

/// <summary>
/// Product catalog management and barcode generation for FINZONE POS.
/// </summary>
[Authorize]
public class ProductsController : ApiControllerBase
{
    /// <summary>
    /// Retrieve products with optional filtering by search term, category, or supplier.
    /// </summary>
    [HttpGet]
    [Authorize(Policy = "Query.Products")]
    [ProducesResponseType(typeof(IReadOnlyList<ProductDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<ProductDto>>> GetProducts(
        [FromQuery] string? searchTerm,
        [FromQuery] int? categoryId,
        [FromQuery] int? supplierId)
    {
        var result = await Mediator.Send(new GetProductsQuery(searchTerm, categoryId, supplierId));
        return Ok(result);
    }

    /// <summary>
    /// Retrieve a single product by unique ID.
    /// </summary>
    [HttpGet("{id:int}")]
    [Authorize(Policy = "Query.Products")]
    [ProducesResponseType(typeof(ProductDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ProductDto>> GetProductById(int id)
    {
        var result = await Mediator.Send(new GetProductByIdQuery(id));
        return Ok(result);
    }

    /// <summary>
    /// Create a new product in the catalog (isolated creation: no auto-inventory, no auto-barcode).
    /// </summary>
    [HttpPost]
    [Authorize(Policy = "Section.Products")]
    [ProducesResponseType(typeof(ProductDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<ProductDto>> CreateProduct([FromBody] CreateProductCommand command)
    {
        var result = await Mediator.Send(command);
        return CreatedAtAction(nameof(GetProductById), new { id = result.Id }, result);
    }

    /// <summary>
    /// Update commercial attributes and reference pricing of an existing product.
    /// </summary>
    [HttpPut("{id:int}")]
    [Authorize(Policy = "Section.Products")]
    [ProducesResponseType(typeof(ProductDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<ProductDto>> UpdateProduct(int id, [FromBody] UpdateProductRequest request)
    {
        var command = new UpdateProductCommand(
            id,
            request.Name,
            request.CategoryId,
            request.SupplierId,
            request.DefaultPurchasePrice,
            request.SellingPrice,
            request.AttributesJson,
            request.ProductKind,
            request.AllowOpenPrice);

        var result = await Mediator.Send(command);
        return Ok(result);
    }

    /// <summary>
    /// Soft-delete a product.
    /// </summary>
    [HttpDelete("{id:int}")]
    [Authorize(Policy = "Section.Products")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteProduct(int id)
    {
        await Mediator.Send(new DeleteProductCommand(id));
        return NoContent();
    }

    /// <summary>
    /// Generate or replace a sequential Code 128 barcode for the product.
    /// </summary>
    [HttpPost("{id:int}/barcode")]
    [Authorize(Policy = "Section.Products")]
    [ProducesResponseType(typeof(BarcodeDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<BarcodeDto>> GenerateBarcode(
        int id,
        [FromBody] GenerateBarcodeRequest? request)
    {
        var command = new GenerateProductBarcodeCommand(
            id,
            request?.ConfirmReplacement ?? false,
            request?.ReplacementReason);

        var result = await Mediator.Send(command);
        return Ok(result);
    }

    /// <summary>
    /// Register an existing manufacturer barcode manually to the specified product.
    /// </summary>
    [HttpPost("{id:int}/barcode/manual")]
    [Authorize(Policy = "Section.Products")]
    [ProducesResponseType(typeof(BarcodeDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<BarcodeDto>> RegisterManualBarcode(
        int id,
        [FromBody] RegisterManualBarcodeRequest request)
    {
        var command = new RegisterManualProductBarcodeCommand(
            id,
            request.BarcodeNumber,
            request.ReplacementReason);

        var result = await Mediator.Send(command);
        return Ok(result);
    }

    /// <summary>
    /// Retrieve printable barcode label payload displaying Selling Price (Decision 01),
    /// Product Name, Barcode Image, and Barcode Number.
    /// </summary>
    [HttpGet("{id:int}/barcode/label")]
    [Authorize(Policy = "Section.Products")]
    [ProducesResponseType(typeof(BarcodeLabelDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<BarcodeLabelDto>> GetBarcodeLabel(int id)
    {
        var result = await Mediator.Send(new GetProductBarcodeLabelQuery(id));
        return Ok(result);
    }

    /// <summary>
    /// Retrieve fashion size/color variants and per-variant stock for a parent product.
    /// </summary>
    [HttpGet("{id:int}/variants")]
    [Authorize(Policy = "Query.Products")]
    [ProducesResponseType(typeof(IReadOnlyList<ProductVariantDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<ProductVariantDto>>> GetVariants(int id)
    {
        var result = await Mediator.Send(new GetProductVariantsQuery(id));
        return Ok(result);
    }

    /// <summary>
    /// Create or update fashion size/color variants for a parent product.
    /// </summary>
    [HttpPost("{id:int}/variants")]
    [Authorize(Policy = "Section.Products")]
    [ProducesResponseType(typeof(IReadOnlyList<ProductVariantDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<ProductVariantDto>>> SaveVariants(int id, [FromBody] List<ProductVariantInput> variants)
    {
        var result = await Mediator.Send(new SaveProductVariantsCommand(id, variants));
        return Ok(result);
    }
}

public record UpdateProductRequest(
    string Name,
    int? CategoryId,
    int? SupplierId,
    decimal DefaultPurchasePrice,
    decimal SellingPrice,
    string? AttributesJson = null,
    string? ProductKind = null,
    bool? AllowOpenPrice = null);

public record GenerateBarcodeRequest(
    bool ConfirmReplacement = false,
    string? ReplacementReason = null);

public record RegisterManualBarcodeRequest(
    string BarcodeNumber,
    string? ReplacementReason = null);
