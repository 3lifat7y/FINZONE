namespace PosSystem.Domain.Common;

/// <summary>
/// Defines the contract for all tenant-scoped domain entities.
/// All records implementing this interface are strictly isolated by TenantId.
/// </summary>
public interface ITenantEntity
{
    Guid TenantId { get; set; }
}
