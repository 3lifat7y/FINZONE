using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Infrastructure.Services;

/// <summary>
/// Tenant-isolated storage path resolution service.
/// Enforces directory scoping to guarantee physical file separation:
/// storage/tenants/{tenantId}/{module}/{year:D4}/{month:D2}/{fileGuid}.ext
/// </summary>
public class TenantStorageService : ITenantStorageService
{
    private readonly ITenantContext _tenantContext;
    private readonly IDateTimeProvider _dateTimeProvider;

    public TenantStorageService(ITenantContext tenantContext, IDateTimeProvider dateTimeProvider)
    {
        _tenantContext = tenantContext;
        _dateTimeProvider = dateTimeProvider;
    }

    public string GenerateTenantFilePath(Guid tenantId, string module, string fileName)
    {
        if (tenantId == Guid.Empty)
        {
            throw new ArgumentException("TenantId cannot be empty.", nameof(tenantId));
        }

        var rawModule = string.IsNullOrWhiteSpace(module) ? "general" : module.Trim().ToLowerInvariant();
        var cleanModule = new string(rawModule
            .Where(c => char.IsLetterOrDigit(c) || c == '-' || c == '_')
            .ToArray());

        if (string.IsNullOrWhiteSpace(cleanModule))
        {
            cleanModule = "general";
        }

        var rawExt = Path.GetExtension(fileName);
        var cleanExt = string.IsNullOrWhiteSpace(rawExt)
            ? string.Empty
            : "." + new string(rawExt.TrimStart('.').Where(char.IsLetterOrDigit).ToArray());

        var fileGuid = Guid.NewGuid();
        var now = _dateTimeProvider.UtcNow;

        return $"storage/tenants/{tenantId}/{cleanModule}/{now.Year:D4}/{now.Month:D2}/{fileGuid}{cleanExt}";
    }

    public string GetCurrentTenantFilePath(string module, string fileName)
    {
        if (!_tenantContext.IsResolved || !_tenantContext.TenantId.HasValue)
        {
            throw new InvalidOperationException("Cannot generate tenant storage path: tenant context is unresolved or missing.");
        }

        return GenerateTenantFilePath(_tenantContext.TenantId.Value, module, fileName);
    }
}
