using System.Text.Json;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Pos.Queries.GetStoreIndustryProfile;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Pos.Commands.UpdateStoreIndustryProfile;

public record UpdateStoreIndustryProfileRequest(
    string IndustryCode,
    string? SubtypeCode,
    List<string>? Capabilities,
    string? CustomConfigurationsJson
);

public record UpdateStoreIndustryProfileCommand(
    string IndustryCode,
    string? SubtypeCode,
    List<string>? Capabilities,
    string? CustomConfigurationsJson
) : IRequest<StoreIndustryProfileDto>;

public class UpdateStoreIndustryProfileCommandHandler : IRequestHandler<UpdateStoreIndustryProfileCommand, StoreIndustryProfileDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ITenantContext _tenantContext;

    public UpdateStoreIndustryProfileCommandHandler(IApplicationDbContext context, ITenantContext tenantContext)
    {
        _context = context;
        _tenantContext = tenantContext;
    }

    public async Task<StoreIndustryProfileDto> Handle(UpdateStoreIndustryProfileCommand request, CancellationToken cancellationToken)
    {
        if (!_tenantContext.TenantId.HasValue || _tenantContext.TenantId.Value == Guid.Empty)
        {
            throw new BusinessRuleValidationException("TENANT_ID_REQUIRED", "Tenant ID is missing or invalid.");
        }

        var tenantId = _tenantContext.TenantId.Value;

        if (string.IsNullOrWhiteSpace(request.IndustryCode))
        {
            throw new BusinessRuleValidationException("INDUSTRY_CODE_REQUIRED", "Industry code cannot be empty.");
        }

        var industryCode = request.IndustryCode.Trim().ToUpperInvariant();
        var industry = await _context.Industries
            .IgnoreQueryFilters()
            .AsNoTracking()
            .FirstOrDefaultAsync(i => i.Id == industryCode, cancellationToken);

        if (industry == null)
        {
            throw new BusinessRuleValidationException("INVALID_INDUSTRY", $"Industry with code '{request.IndustryCode}' was not found.");
        }

        var subtypeCode = !string.IsNullOrWhiteSpace(request.SubtypeCode)
            ? request.SubtypeCode.Trim().ToUpperInvariant()
            : null;

        var subtype = subtypeCode != null
            ? await _context.BusinessSubtypes
                .IgnoreQueryFilters()
                .AsNoTracking()
                .FirstOrDefaultAsync(s => s.Id == subtypeCode && s.IndustryCode == industry.Id, cancellationToken)
            : await _context.BusinessSubtypes
                .IgnoreQueryFilters()
                .AsNoTracking()
                .FirstOrDefaultAsync(s => s.IndustryCode == industry.Id, cancellationToken);

        subtypeCode = subtype?.Id ?? industry.Id;

        var capabilitiesJson = request.Capabilities != null && request.Capabilities.Count > 0
            ? JsonSerializer.Serialize(request.Capabilities)
            : (subtype?.DefaultCapabilitiesJson ?? "[]");

        var configurationsJson = request.CustomConfigurationsJson ?? (subtype?.DefaultConfigurationsJson ?? "{}");

        var profile = await _context.TenantIndustryProfiles
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(p => p.TenantId == tenantId, cancellationToken);

        if (profile == null)
        {
            profile = new TenantIndustryProfile(
                tenantId,
                industry.Id,
                subtypeCode,
                capabilitiesJson,
                configurationsJson
            );
            await _context.TenantIndustryProfiles.AddAsync(profile, cancellationToken);
        }
        else
        {
            if (!string.Equals(profile.IndustryCode, industry.Id, StringComparison.OrdinalIgnoreCase))
            {
                throw new BusinessRuleValidationException(
                    "INDUSTRY_CHANGE_FORBIDDEN",
                    "لا يمكن تغيير النشاط التجاري لمتجر قائم. يرجى إنشاء متجر جديد للنشاط الآخر.");
            }

            profile.UpdateProfile(
                industry.Id,
                subtypeCode,
                capabilitiesJson,
                configurationsJson
            );
        }

        await _context.SaveChangesAsync(cancellationToken);

        var tenant = await _context.Tenants
            .IgnoreQueryFilters()
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == tenantId, cancellationToken);

        List<string> resolvedCapabilities = [];
        try
        {
            resolvedCapabilities = JsonSerializer.Deserialize<List<string>>(profile.ConfiguredCapabilitiesJson) ?? [];
        }
        catch
        {
            resolvedCapabilities = [];
        }

        return new StoreIndustryProfileDto(
            TenantId: tenantId,
            StoreName: tenant?.Name ?? "المتجر",
            IndustryCode: profile.IndustryCode,
            IndustryNameAr: industry.NameAr,
            IndustryNameEn: industry.Name,
            SubtypeCode: profile.SubtypeCode,
            SubtypeNameAr: subtype?.NameAr ?? profile.SubtypeCode,
            SubtypeNameEn: subtype?.Name ?? profile.SubtypeCode,
            Icon: industry.Icon ?? "store",
            Capabilities: resolvedCapabilities,
            CustomConfigurationsJson: profile.CustomConfigurationsJson,
            HasValidProfile: true
        );
    }
}
