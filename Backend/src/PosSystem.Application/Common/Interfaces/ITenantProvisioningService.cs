using PosSystem.Application.Features.Onboarding.Commands.RegisterTenant;
using PosSystem.Application.Features.Onboarding.Models;

namespace PosSystem.Application.Common.Interfaces;

/// <summary>
/// Service abstraction for orchestrating atomic multi-step merchant registration, store initialization,
/// security credential enrollment, and pre-commit token signing.
/// </summary>
public interface ITenantProvisioningService
{
    Task<TenantProvisioningResultDto> ProvisionTenantAsync(RegisterTenantCommand command, CancellationToken ct = default);
}
