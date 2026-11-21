namespace PosSystem.Application.Common.Interfaces;

/// <summary>
/// Service abstraction for generating clean, transliterated, and collision-resistant tenant store slugs.
/// </summary>
public interface IStoreSlugService
{
    /// <summary>
    /// Generates a globally unique slug from the given store name with transliteration and collision fallback.
    /// </summary>
    Task<string> GenerateUniqueSlugAsync(string storeName, Guid tenantId, CancellationToken ct = default);

    /// <summary>
    /// Generates the deterministic collision-resistant fallback slug for a tenant.
    /// </summary>
    string GenerateFallbackSlug(Guid tenantId);
}
