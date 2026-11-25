using System.Text.Json;
using PosSystem.Domain.Entities;

namespace PosSystem.Application.Features.Purchases.DTOs;

public record PurchaseItemInputDto(
    int ProductId,
    decimal Quantity,
    decimal ActualPurchasePricePerUnit,
    int? ProductVariantId = null,
    string? BatchNumber = null,
    DateTime? ExpiryDate = null,
    List<string>? SerialNumbers = null);

public record PurchaseInvoiceItemDto(
    int Id,
    int ProductId,
    string ProductName,
    decimal Quantity,
    decimal ActualPurchasePricePerUnit,
    decimal LineTotal,
    string? BarcodeNumber = null,
    int? ProductVariantId = null,
    string? VariantLabel = null,
    string? BatchNumber = null,
    DateTime? ExpiryDate = null,
    List<string>? SerialNumbers = null);

public static class PurchaseItemMapper
{
    public static string? SerializeSerials(List<string>? serials)
    {
        if (serials == null || serials.Count == 0) return null;
        var clean = serials
            .Where(s => !string.IsNullOrWhiteSpace(s))
            .Select(s => s.Trim().ToUpperInvariant())
            .ToList();
        return clean.Count == 0 ? null : JsonSerializer.Serialize(clean);
    }

    public static List<string>? DeserializeSerials(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return null;
        try
        {
            return JsonSerializer.Deserialize<List<string>>(json);
        }
        catch
        {
            return null;
        }
    }

    public static PurchaseInvoiceItemDto ToDto(PurchaseInvoiceItem i, string? barcodeNumber = null)
    {
        var variantLabel = i.ProductVariant != null
            ? $"{i.ProductVariant.Size} / {i.ProductVariant.Color} ({i.ProductVariant.VariantSku})"
            : null;
        return new PurchaseInvoiceItemDto(
            i.Id,
            i.ProductId,
            i.ProductNameSnapshot,
            i.Quantity,
            i.ActualPurchasePricePerUnit,
            i.LineTotal,
            barcodeNumber ?? i.Product?.Barcode?.BarcodeNumber,
            i.ProductVariantId,
            variantLabel,
            i.BatchNumber,
            i.ExpiryDate,
            DeserializeSerials(i.SerialNumbersJson));
    }
}

public record PurchaseInvoiceDto(
    int Id,
    string InvoiceNumber,
    int SupplierId,
    string SupplierName,
    DateTime InvoiceDate,
    decimal TotalAmount,
    string Status,
    DateTime? ReceivedAtUtc,
    DateTime? CancelledAtUtc,
    int? CancelledByUserId,
    string? CancellationReason,
    DateTime CreatedAtUtc,
    IReadOnlyList<PurchaseInvoiceItemDto> Items,
    int? RecordedByUserId = null,
    string? RecordedByUserName = null,
    int? ReceivedByUserId = null,
    string? ReceivedByUserName = null,
    string? CancelledByUserName = null);

public record PurchaseInvoiceSummaryDto(
    int Id,
    string InvoiceNumber,
    int SupplierId,
    string SupplierName,
    DateTime InvoiceDate,
    decimal TotalAmount,
    string Status,
    int TotalItemsCount,
    DateTime CreatedAtUtc,
    DateTime? LastModifiedAtUtc = null);
