namespace PosSystem.Domain.Common;

/// <summary>
/// Base class for domain entities requiring audit timestamps and tracking.
/// </summary>
/// <typeparam name="TKey">Type of primary key.</typeparam>
public abstract class AuditableEntity<TKey> : BaseEntity<TKey>
{
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public int? CreatedByUserId { get; set; }

    public DateTime? LastModifiedAtUtc { get; set; }

    public int? LastModifiedByUserId { get; set; }

    public bool IsDeleted { get; set; } = false;

    public DateTime? DeletedAtUtc { get; set; }

    public int? DeletedByUserId { get; set; }
}
