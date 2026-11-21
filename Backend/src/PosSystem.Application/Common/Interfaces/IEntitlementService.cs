namespace PosSystem.Application.Common.Interfaces;

public interface IEntitlementService
{
    Task<bool> HasFeatureAsync(Guid tenantId, string featureCode, CancellationToken ct = default);
    Task ValidateCapabilityAccessAsync(Guid tenantId, string featureCode, CancellationToken ct = default);
    Task<IReadOnlyCollection<string>> GetEntitledFeaturesAsync(Guid tenantId, CancellationToken ct = default);
    void InvalidateCache(Guid tenantId);
}
