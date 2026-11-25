using System.Text.Json;
using System.Text.Json.Nodes;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Products.Common;

/// <summary>
/// Centralized industry-aware schema parser, validator, and normalizer for Product.AttributesJson
/// as well as DEC-03 / DEC-11 behavioral flags (ProductKind, AllowOpenPrice).
/// </summary>
public static class ProductAttributesSchema
{
    public const string ProductKindStockItem = "StockItem";
    public const string ProductKindMenuDish = "MenuDish";
    public const string ProductKindService = "Service";

    public static readonly IReadOnlyList<string> AllowedProductKinds = new[]
    {
        ProductKindStockItem,
        ProductKindMenuDish,
        ProductKindService
    };

    public static string NormalizeIndustryCode(string? industryCode)
    {
        if (string.IsNullOrWhiteSpace(industryCode))
            return string.Empty;

        var normalized = industryCode.Trim().ToUpperInvariant();
        return normalized == "FOOD_GROCERY" ? "RETAIL_FOOD" : normalized;
    }

    public static bool IsValidProductKind(string? productKind)
    {
        if (string.IsNullOrWhiteSpace(productKind)) return false;
        return AllowedProductKinds.Any(k => string.Equals(k, productKind.Trim(), StringComparison.Ordinal));
    }

    /// <summary>
    /// Validates and normalizes product attributes JSON against structural and domain constraints
    /// for the active tenant industry profile.
    /// </summary>
    public static string? ValidateAndNormalize(
        string? attributesJson,
        string? industryCode,
        string? explicitProductKind = null,
        bool? explicitAllowOpenPrice = null)
    {
        var hasJson = !string.IsNullOrWhiteSpace(attributesJson);
        var hasExplicitKind = !string.IsNullOrWhiteSpace(explicitProductKind);
        var hasExplicitOpenPrice = explicitAllowOpenPrice.HasValue;

        if (!hasJson && !hasExplicitKind && !hasExplicitOpenPrice)
        {
            return null;
        }

        JsonObject jsonObject;
        if (hasJson)
        {
            JsonNode? parsed;
            try
            {
                parsed = JsonNode.Parse(attributesJson!);
            }
            catch (JsonException)
            {
                throw new BusinessRuleValidationException(
                    "INVALID_PRODUCT_ATTRIBUTES",
                    "صيغة بيانات المواصفات الإضافية (AttributesJson) غير صالحة ويجب أن تكون كائن JSON صحيح.");
            }

            if (parsed is not JsonObject obj)
            {
                throw new BusinessRuleValidationException(
                    "INVALID_PRODUCT_ATTRIBUTES",
                    "بيانات المواصفات الإضافية (AttributesJson) يجب أن تكون من نوع JSON Object.");
            }

            jsonObject = obj;
        }
        else
        {
            jsonObject = new JsonObject();
        }

        // Validate ProductKind if supplied explicitly or inside JSON
        string? resolvedKind = null;
        if (hasExplicitKind)
        {
            var trimmedKind = explicitProductKind!.Trim();
            if (!IsValidProductKind(trimmedKind))
            {
                throw new BusinessRuleValidationException(
                    "INVALID_PRODUCT_KIND",
                    $"نوع العنصر '{trimmedKind}' غير صالح. القيم المسموحة: StockItem, MenuDish, Service.");
            }
            resolvedKind = trimmedKind;
            jsonObject["productKind"] = trimmedKind;
        }
        else if (jsonObject.TryGetPropertyValue("productKind", out var kindNode) && kindNode != null)
        {
            var kindStr = kindNode.GetValueKind() == JsonValueKind.String ? kindNode.GetValue<string>() : null;
            if (!IsValidProductKind(kindStr))
            {
                throw new BusinessRuleValidationException(
                    "INVALID_PRODUCT_KIND",
                    $"نوع العنصر '{kindStr}' غير صالح. القيم المسموحة: StockItem, MenuDish, Service.");
            }
            resolvedKind = kindStr!.Trim();
        }
        else if (jsonObject.TryGetPropertyValue("isService", out var isServiceNode) &&
                 isServiceNode?.GetValueKind() == JsonValueKind.True)
        {
            resolvedKind = ProductKindService;
            jsonObject["productKind"] = ProductKindService;
        }

        if (hasExplicitOpenPrice)
        {
            jsonObject["allowOpenPrice"] = explicitAllowOpenPrice!.Value;
        }

        // Validate industry-relevant structured constraints
        var normalizedIndustry = NormalizeIndustryCode(industryCode);
        ValidateNumericAndFieldConstraints(jsonObject, normalizedIndustry, resolvedKind);

        var compactJson = jsonObject.ToJsonString(new JsonSerializerOptions { WriteIndented = false });
        if (compactJson.Length > 2048)
        {
            throw new BusinessRuleValidationException(
                "ATTRIBUTES_JSON_TOO_LONG",
                "بيانات المواصفات التخصصية تجاوزت الحد الأقصى المسموح به (2048 حرفاً). يرجى تقليل عدد المتغيرات أو الإضافات.");
        }

        return compactJson;
    }

    private static void ValidateNumericAndFieldConstraints(
        JsonObject obj,
        string normalizedIndustry,
        string? resolvedKind)
    {
        // Restaurant Dish check: non-restaurant shouldn't declare MenuDish if industry is strictly another specialized sector
        if (!string.IsNullOrEmpty(normalizedIndustry) &&
            resolvedKind == ProductKindMenuDish &&
            normalizedIndustry != "RESTAURANT_CAFE")
        {
            throw new BusinessRuleValidationException(
                "PRODUCT_KIND_MISMATCH",
                "نوع العنصر 'MenuDish' مخصص لنشاط المطاعم والكافيهات فقط.");
        }

        if (TryGetNumber(obj, "defaultTareGrams", out var tare) && tare < 0)
        {
            throw new BusinessRuleValidationException("INVALID_TARE_WEIGHT", "وزن العبوة الفارغة لا يمكن أن يكون سالباً.");
        }

        if (TryGetNumber(obj, "stripsPerBox", out var strips) && strips < 1)
        {
            throw new BusinessRuleValidationException("INVALID_STRIPS_PER_BOX", "عدد الأشرطة في العلبة يجب أن يكون 1 على الأقل.");
        }

        if (TryGetNumber(obj, "tabsPerStrip", out var tabs) && tabs < 1)
        {
            throw new BusinessRuleValidationException("INVALID_TABS_PER_STRIP", "عدد الأقراص في الشريط يجب أن يكون 1 على الأقل.");
        }

        if (TryGetNumber(obj, "warrantyMonths", out var warranty) && (warranty < 0 || warranty > 240))
        {
            throw new BusinessRuleValidationException("INVALID_WARRANTY_MONTHS", "مدة الضمان بالشهور يجب أن تكون بين 0 و 240 شهراً.");
        }

        if (obj.TryGetPropertyValue("pluCode", out var pluNode) && pluNode != null &&
            pluNode.GetValueKind() == JsonValueKind.String)
        {
            var plu = pluNode.GetValue<string>();
            if (plu.Length > 20)
            {
                throw new BusinessRuleValidationException("INVALID_PLU_CODE", "كود الميزان (PLU) لا يمكن أن يتجاوز 20 حرفاً.");
            }
        }

        if (obj.TryGetPropertyValue("sizes", out var sizesNode) && sizesNode is JsonArray sizesArray)
        {
            foreach (var item in sizesArray)
            {
                if (item is JsonObject sizeObj && TryGetNumber(sizeObj, "extraPrice", out var extraPrice) && extraPrice < 0)
                {
                    throw new BusinessRuleValidationException("INVALID_SIZE_PRICE", "السعر الإضافي للحجم لا يمكن أن يكون سالباً.");
                }
            }
        }
    }

    private static bool TryGetNumber(JsonObject obj, string key, out decimal value)
    {
        value = 0m;
        if (!obj.TryGetPropertyValue(key, out var node) || node == null)
            return false;

        if (node.GetValueKind() != JsonValueKind.Number)
            return false;

        try
        {
            value = node.GetValue<decimal>();
            return true;
        }
        catch
        {
            return false;
        }
    }

    public static string ExtractProductKind(string? attributesJson)
    {
        if (string.IsNullOrWhiteSpace(attributesJson))
            return ProductKindStockItem;

        try
        {
            using var doc = JsonDocument.Parse(attributesJson);
            if (doc.RootElement.ValueKind != JsonValueKind.Object)
                return ProductKindStockItem;

            if (doc.RootElement.TryGetProperty("productKind", out var kindEl) &&
                kindEl.ValueKind == JsonValueKind.String)
            {
                var k = kindEl.GetString();
                if (IsValidProductKind(k))
                    return k!;
            }

            if (doc.RootElement.TryGetProperty("isService", out var svcEl) &&
                svcEl.ValueKind == JsonValueKind.True)
            {
                return ProductKindService;
            }
        }
        catch
        {
            // Malformed legacy payloads default safely to StockItem
        }

        return ProductKindStockItem;
    }

    public static bool ExtractAllowOpenPrice(string? attributesJson)
    {
        if (string.IsNullOrWhiteSpace(attributesJson))
            return false;

        try
        {
            using var doc = JsonDocument.Parse(attributesJson);
            if (doc.RootElement.ValueKind == JsonValueKind.Object &&
                doc.RootElement.TryGetProperty("allowOpenPrice", out var openPriceEl))
            {
                return openPriceEl.ValueKind == JsonValueKind.True;
            }
        }
        catch
        {
            // Safe default
        }

        return false;
    }

    /// <summary>
    /// DEC-11 Exemption: Prepared restaurant menu dishes (MenuDish) and non-stock retail services (Service)
    /// do not require prior purchase receiving and must not decrement physical warehouse inventory on sale.
    /// </summary>
    public static bool IsStockExempt(string? attributesJson)
    {
        var kind = ExtractProductKind(attributesJson);
        return kind == ProductKindMenuDish || kind == ProductKindService;
    }

    /// <summary>
    /// DEC-03 Exemption check: Stocked commercial items in Pharmacy, Supermarket, Electronics, Fashion, and General Retail
    /// may register an existing manufacturer / international barcode directly during product creation.
    /// </summary>
    public static bool AllowsExternalBarcodeAtCreation(string? industryCode, string resolvedProductKind)
    {
        if (resolvedProductKind == ProductKindMenuDish || resolvedProductKind == ProductKindService)
            return false;

        var normalized = NormalizeIndustryCode(industryCode);
        return string.IsNullOrEmpty(normalized) ||
               normalized == "HEALTHCARE_PHARMACY" ||
               normalized == "RETAIL_FOOD" ||
               normalized == "ELECTRONICS" ||
               normalized == "RETAIL_FASHION" ||
               normalized == "GENERAL_RETAIL" ||
               normalized == "RESTAURANT_CAFE";
    }

    public static bool RequiresSerial(string? productAttributesJson)
    {
        if (string.IsNullOrWhiteSpace(productAttributesJson))
            return false;

        try
        {
            using var doc = JsonDocument.Parse(productAttributesJson);
            return doc.RootElement.ValueKind == JsonValueKind.Object &&
                   doc.RootElement.TryGetProperty("requiresSerial", out var el) &&
                   el.ValueKind == JsonValueKind.True;
        }
        catch
        {
            return false;
        }
    }

    public static bool HasRecordedSerial(string? lineAttributesJson)
    {
        var (serial, imei) = ExtractSerialOrImei(lineAttributesJson);
        return !string.IsNullOrWhiteSpace(serial) || !string.IsNullOrWhiteSpace(imei);
    }

    public static (string? SerialNumber, string? Imei) ExtractSerialOrImei(string? attributesJson)
    {
        if (string.IsNullOrWhiteSpace(attributesJson))
            return (null, null);

        try
        {
            using var doc = JsonDocument.Parse(attributesJson);
            if (doc.RootElement.ValueKind != JsonValueKind.Object)
                return (null, null);

            string? serial = null;
            if (doc.RootElement.TryGetProperty("serialNumber", out var serialEl) &&
                serialEl.ValueKind == JsonValueKind.String)
            {
                var s = serialEl.GetString();
                if (!string.IsNullOrWhiteSpace(s))
                    serial = s.Trim().ToUpperInvariant();
            }

            string? imei = null;
            if (doc.RootElement.TryGetProperty("imei", out var imeiEl) &&
                imeiEl.ValueKind == JsonValueKind.String)
            {
                var i = imeiEl.GetString();
                if (!string.IsNullOrWhiteSpace(i))
                    imei = i.Trim().ToUpperInvariant();
            }

            return (serial, imei);
        }
        catch
        {
            return (null, null);
        }
    }

    public static bool RequiresExpiry(string? productAttributesJson)
    {
        if (string.IsNullOrWhiteSpace(productAttributesJson))
            return false;

        try
        {
            using var doc = JsonDocument.Parse(productAttributesJson);
            if (doc.RootElement.ValueKind != JsonValueKind.Object)
                return false;

            foreach (var prop in new[] { "requiresExpiry", "hasExpiry", "trackExpiry", "expiryTracked" })
            {
                if (doc.RootElement.TryGetProperty(prop, out var el) && el.ValueKind == JsonValueKind.True)
                    return true;
            }

            return doc.RootElement.TryGetProperty("expiryDate", out var expEl) &&
                   expEl.ValueKind == JsonValueKind.String &&
                   !string.IsNullOrWhiteSpace(expEl.GetString());
        }
        catch
        {
            return false;
        }
    }

    public static bool IsColdChainOrInjection(string? productAttributesJson)
    {
        if (string.IsNullOrWhiteSpace(productAttributesJson))
            return false;

        try
        {
            using var doc = JsonDocument.Parse(productAttributesJson);
            if (doc.RootElement.ValueKind != JsonValueKind.Object)
                return false;

            foreach (var prop in new[] { "isColdChain", "coldChain", "isInjection", "requiresRefrigeration" })
            {
                if (doc.RootElement.TryGetProperty(prop, out var el) && el.ValueKind == JsonValueKind.True)
                    return true;
            }

            if (doc.RootElement.TryGetProperty("dosageForm", out var dfEl) && dfEl.ValueKind == JsonValueKind.String)
            {
                var df = dfEl.GetString() ?? string.Empty;
                if (df.Contains("Injection", StringComparison.OrdinalIgnoreCase) ||
                    df.Contains("حقن") ||
                    df.Contains("أنسولين") ||
                    df.Contains("تبريد"))
                {
                    return true;
                }
            }
        }
        catch
        {
            return false;
        }

        return false;
    }

    public static int ExtractWarrantyMonths(string? productAttributesJson)
    {
        if (string.IsNullOrWhiteSpace(productAttributesJson))
            return 0;

        try
        {
            using var doc = JsonDocument.Parse(productAttributesJson);
            if (doc.RootElement.ValueKind == JsonValueKind.Object &&
                doc.RootElement.TryGetProperty("warrantyMonths", out var el) &&
                el.ValueKind == JsonValueKind.Number &&
                el.TryGetInt32(out var months) &&
                months > 0)
            {
                return months;
            }
        }
        catch
        {
            // Safe default
        }

        return 0;
    }

    public static string? ExtractBatchNumber(string? attributesJson)
    {
        if (string.IsNullOrWhiteSpace(attributesJson))
            return null;

        try
        {
            using var doc = JsonDocument.Parse(attributesJson);
            if (doc.RootElement.ValueKind == JsonValueKind.Object &&
                doc.RootElement.TryGetProperty("batchNumber", out var el) &&
                el.ValueKind == JsonValueKind.String)
            {
                var b = el.GetString();
                return string.IsNullOrWhiteSpace(b) ? null : b.Trim();
            }
        }
        catch
        {
            // Safe default
        }

        return null;
    }

    public static int? ExtractProductVariantId(string? attributesJson)
    {
        if (string.IsNullOrWhiteSpace(attributesJson))
            return null;

        try
        {
            using var doc = JsonDocument.Parse(attributesJson);
            if (doc.RootElement.ValueKind == JsonValueKind.Object &&
                doc.RootElement.TryGetProperty("productVariantId", out var el) &&
                el.ValueKind == JsonValueKind.Number &&
                el.TryGetInt32(out var id) &&
                id > 0)
            {
                return id;
            }
        }
        catch
        {
            // Safe default
        }

        return null;
    }
}
