using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Atomic sequential counter for tenant-scoped internal barcode generation (starting at 100001).
/// Guarantees independent sequences per store without sequence contention or leakage.
/// </summary>
public class TenantBarcodeCounter
{
    public Guid TenantId { get; private set; }
    public long LastSequenceNumber { get; private set; } = 100000;
    public byte[] RowVersion { get; private set; } = Array.Empty<byte>();

    // Navigation property
    public virtual Tenant? Tenant { get; private set; }

    // EF Core parameterless constructor
    protected TenantBarcodeCounter() { }

    public TenantBarcodeCounter(Guid tenantId, long initialSequenceNumber = 100000)
    {
        if (tenantId == Guid.Empty)
        {
            throw new BusinessRuleValidationException("INVALID_TENANT_ID", "Tenant ID cannot be empty.");
        }

        TenantId = tenantId;
        LastSequenceNumber = initialSequenceNumber;
    }

    public void Increment()
    {
        LastSequenceNumber++;
    }
}
