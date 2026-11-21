using System.Text;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Infrastructure.Services;

public class StoreSlugService : IStoreSlugService
{
    private readonly IApplicationDbContext _context;

    private static readonly Dictionary<char, string> ArabicToLatinMap = new()
    {
        ['ا'] = "a", ['أ'] = "a", ['إ'] = "a", ['آ'] = "a", ['ء'] = "a",
        ['ب'] = "b", ['ت'] = "t", ['ة'] = "t", ['ث'] = "th",
        ['ج'] = "j", ['ح'] = "h", ['خ'] = "kh",
        ['د'] = "d", ['ذ'] = "dh", ['ر'] = "r", ['ز'] = "z",
        ['س'] = "s", ['ش'] = "sh", ['ص'] = "s", ['ض'] = "d",
        ['ط'] = "t", ['ظ'] = "z", ['ع'] = "a", ['غ'] = "gh",
        ['ف'] = "f", ['ق'] = "q", ['ك'] = "k", ['ل'] = "l",
        ['م'] = "m", ['ن'] = "n", ['ه'] = "h", ['و'] = "w",
        ['ي'] = "y", ['ى'] = "y", ['ئ'] = "y"
    };

    public StoreSlugService(IApplicationDbContext context)
    {
        _context = context;
    }

    public string GenerateFallbackSlug(Guid tenantId)
    {
        return $"store-{tenantId:N}";
    }

    public async Task<string> GenerateUniqueSlugAsync(string storeName, Guid tenantId, CancellationToken ct = default)
    {
        var rawTransliterated = TransliterateToAscii(storeName);
        var baseSlug = CleanSlug(rawTransliterated);

        if (string.IsNullOrWhiteSpace(baseSlug) || baseSlug.Length < 2)
        {
            return GenerateFallbackSlug(tenantId);
        }

        // Truncate to 85 chars to leave room for "-xx" suffix (DB max is 100)
        if (baseSlug.Length > 85)
        {
            baseSlug = baseSlug[..85].TrimEnd('-');
        }

        // Check if candidate is available
        var exists = await _context.Tenants.AnyAsync(t => t.Slug == baseSlug, ct);
        if (!exists)
        {
            return baseSlug;
        }

        // Attempt numeric suffixes 2 through 10
        for (int suffix = 2; suffix <= 10; suffix++)
        {
            var candidate = $"{baseSlug}-{suffix}";
            var candidateExists = await _context.Tenants.AnyAsync(t => t.Slug == candidate, ct);
            if (!candidateExists)
            {
                return candidate;
            }
        }

        // Ultimate collision-resistant fallback: store-{tenantId:N} (38 chars)
        return GenerateFallbackSlug(tenantId);
    }

    private static string TransliterateToAscii(string text)
    {
        if (string.IsNullOrWhiteSpace(text)) return string.Empty;

        var sb = new StringBuilder();
        foreach (var c in text)
        {
            // Remove Arabic harakat/tashkeel
            if (c >= '\u064B' && c <= '\u0652')
            {
                continue;
            }

            if (ArabicToLatinMap.TryGetValue(c, out var latin))
            {
                sb.Append(latin);
            }
            else
            {
                sb.Append(c);
            }
        }

        return sb.ToString();
    }

    private static string CleanSlug(string input)
    {
        if (string.IsNullOrWhiteSpace(input)) return string.Empty;

        var lowered = input.ToLowerInvariant();
        // Replace non-alphanumeric with hyphen
        var normalized = Regex.Replace(lowered, @"[^a-z0-9]+", "-");
        // Collapse multiple hyphens into one
        normalized = Regex.Replace(normalized, @"-+", "-");
        // Trim hyphens from edges
        return normalized.Trim('-');
    }
}
