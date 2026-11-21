using MediatR;
using PosSystem.Application.Features.Onboarding.Models;

namespace PosSystem.Application.Features.Onboarding.Commands.RegisterTenant;

public record RegisterTenantCommand : IRequest<TenantProvisioningResultDto>
{
    // Step 1: Service
    public string ServiceCode { get; init; } = "POS";

    // Step 2: Industry
    public string IndustryCode { get; init; } = string.Empty;

    // Step 3: Subtype & Capabilities
    public string BusinessSubtypeCode { get; init; } = string.Empty;
    public List<string> SelectedCapabilities { get; init; } = [];

    // Step 4: Plan
    public string PlanCode { get; init; } = "Starter";

    // Step 5: Account Info
    public string FullName { get; init; } = string.Empty;
    public string PhoneNumber { get; init; } = string.Empty;
    public string VerificationToken { get; init; } = string.Empty;
    public string Password { get; init; } = string.Empty;

    // Step 6: Store Info
    public string StoreName { get; init; } = string.Empty;
    public string Currency { get; init; } = "EGP";
    public string Timezone { get; init; } = "Africa/Cairo";
    public string? LogoUrl { get; init; }
    public string? ReceiptHeader { get; init; }
    public string? ReceiptFooter { get; init; }

    // Step 7: Security & Review
    public string PersonalPin { get; init; } = string.Empty;
    public string ConfirmPersonalPin { get; init; } = string.Empty;
}
