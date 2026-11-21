using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Atomic sequential counter for tenant-scoped sales invoice and return numbering.
/// Guarantees independent sequences per store without sequence contention or leakage.
/// </summary>
public class TenantInvoiceCounter
{
    public Guid TenantId { get; private set; }
    public long LastInvoiceNumber { get; private set; } = 100000;
    public long LastReturnNumber { get; private set; } = 100000;
    public byte[] RowVersion { get; private set; } = Array.Empty<byte>();

    // Navigation property
    public virtual Tenant? Tenant { get; private set; }

    // EF Core parameterless constructor
    protected TenantInvoiceCounter() { }

    public TenantInvoiceCounter(Guid tenantId, long initialInvoiceNumber = 100000, long initialReturnNumber = 100000)
    {
        if (tenantId == Guid.Empty)
        {
            throw new BusinessRuleValidationException("INVALID_TENANT_ID", "Tenant ID cannot be empty.");
        }

        TenantId = tenantId;
        LastInvoiceNumber = initialInvoiceNumber;
        LastReturnNumber = initialReturnNumber;
    }

    public void IncrementInvoice()
    {
        LastInvoiceNumber++;
    }

    public void IncrementReturn()
    {
        LastReturnNumber++;
    }
}
