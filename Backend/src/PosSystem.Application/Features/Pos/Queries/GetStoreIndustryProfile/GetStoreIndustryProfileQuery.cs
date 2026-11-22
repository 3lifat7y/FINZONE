using System.Text.Json;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Application.Features.Pos.Queries.GetStoreIndustryProfile;

public record StoreIndustryProfileDto(
    Guid TenantId,
    string StoreName,
    string IndustryCode,
    string IndustryNameAr,
    string IndustryNameEn,
    string SubtypeCode,
    string SubtypeNameAr,
    string SubtypeNameEn,
    string? Icon,
    IReadOnlyList<string> Capabilities,
    string? CustomConfigurationsJson,
    bool HasValidProfile
);

public record GetStoreIndustryProfileQuery : IRequest<StoreIndustryProfileDto>;

public class GetStoreIndustryProfileQueryHandler : IRequestHandler<GetStoreIndustryProfileQuery, StoreIndustryProfileDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ITenantContext _tenantContext;

    public GetStoreIndustryProfileQueryHandler(IApplicationDbContext context, ITenantContext tenantContext)
    {
        _context = context;
        _tenantContext = tenantContext;
    }

    public async Task<StoreIndustryProfileDto> Handle(GetStoreIndustryProfileQuery request, CancellationToken cancellationToken)
    {
        if (!_tenantContext.TenantId.HasValue || _tenantContext.TenantId.Value == Guid.Empty)
        {
            return new StoreIndustryProfileDto(
                TenantId: Guid.Empty,
                StoreName: string.Empty,
                IndustryCode: string.Empty,
                IndustryNameAr: string.Empty,
                IndustryNameEn: string.Empty,
                SubtypeCode: string.Empty,
                SubtypeNameAr: string.Empty,
                SubtypeNameEn: string.Empty,
                Icon: null,
                Capabilities: [],
                CustomConfigurationsJson: null,
                HasValidProfile: false
            );
        }

        var tenantId = _tenantContext.TenantId.Value;

        var tenant = await _context.Tenants
            .IgnoreQueryFilters()
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == tenantId, cancellationToken);

        var storeName = tenant?.Name ?? "المتجر";

        var profile = await _context.TenantIndustryProfiles
            .IgnoreQueryFilters()
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.TenantId == tenantId, cancellationToken);

        if (profile == null)
        {
            return new StoreIndustryProfileDto(
                TenantId: tenantId,
                StoreName: storeName,
                IndustryCode: string.Empty,
                IndustryNameAr: string.Empty,
                IndustryNameEn: string.Empty,
                SubtypeCode: string.Empty,
                SubtypeNameAr: string.Empty,
                SubtypeNameEn: string.Empty,
                Icon: null,
                Capabilities: [],
                CustomConfigurationsJson: null,
                HasValidProfile: false
            );
        }

        var industry = await _context.Industries
            .IgnoreQueryFilters()
            .AsNoTracking()
            .FirstOrDefaultAsync(i => i.Id == profile.IndustryCode, cancellationToken);

        var subtype = await _context.BusinessSubtypes
            .IgnoreQueryFilters()
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == profile.SubtypeCode && s.IndustryCode == profile.IndustryCode, cancellationToken);

        List<string> capabilities = [];
        if (!string.IsNullOrWhiteSpace(profile.ConfiguredCapabilitiesJson))
        {
            try
            {
                capabilities = JsonSerializer.Deserialize<List<string>>(profile.ConfiguredCapabilitiesJson) ?? [];
            }
            catch
            {
                capabilities = [];
            }
        }

        return new StoreIndustryProfileDto(
            TenantId: tenantId,
            StoreName: storeName,
            IndustryCode: profile.IndustryCode,
            IndustryNameAr: industry?.NameAr ?? profile.IndustryCode,
            IndustryNameEn: industry?.Name ?? profile.IndustryCode,
            SubtypeCode: profile.SubtypeCode,
            SubtypeNameAr: subtype?.NameAr ?? profile.SubtypeCode,
            SubtypeNameEn: subtype?.Name ?? profile.SubtypeCode,
            Icon: industry?.Icon ?? "store",
            Capabilities: capabilities,
            CustomConfigurationsJson: profile.CustomConfigurationsJson,
            HasValidProfile: true
        );
    }
}
