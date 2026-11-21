using MediatR;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Onboarding.Models;

namespace PosSystem.Application.Features.Onboarding.Commands.RegisterTenant;

public class RegisterTenantCommandHandler : IRequestHandler<RegisterTenantCommand, TenantProvisioningResultDto>
{
    private readonly ITenantProvisioningService _provisioningService;

    public RegisterTenantCommandHandler(ITenantProvisioningService provisioningService)
    {
        _provisioningService = provisioningService;
    }

    public async Task<TenantProvisioningResultDto> Handle(RegisterTenantCommand request, CancellationToken cancellationToken)
    {
        return await _provisioningService.ProvisionTenantAsync(request, cancellationToken);
    }
}
