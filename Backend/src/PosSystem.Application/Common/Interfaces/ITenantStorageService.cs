namespace PosSystem.Application.Common.Interfaces;

/// <summary>
/// Tenant-isolated file storage path and naming service.
/// Enforces directory scoping to prevent cross-tenant asset access.
/// </summary>
public interface ITenantStorageService
{
    string GenerateTenantFilePath(Guid tenantId, string module, string fileName);
    string GetCurrentTenantFilePath(string module, string fileName);
}
