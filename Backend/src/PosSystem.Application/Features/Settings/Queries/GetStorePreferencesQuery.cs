using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Settings.DTOs;

namespace PosSystem.Application.Features.Settings.Queries;

public record GetStorePreferencesQuery : IRequest<StorePreferencesDto>;

public class GetStorePreferencesQueryHandler : IRequestHandler<GetStorePreferencesQuery, StorePreferencesDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ITenantContext _tenantContext;

    public GetStorePreferencesQueryHandler(IApplicationDbContext context, ITenantContext tenantContext)
    {
        _context = context;
        _tenantContext = tenantContext;
    }

    public async Task<StorePreferencesDto> Handle(GetStorePreferencesQuery request, CancellationToken cancellationToken)
    {
        var tenantId = _tenantContext.TenantId ?? Guid.Empty;
        if (tenantId == Guid.Empty)
        {
            return new StorePreferencesDto("EGP", "Africa/Cairo");
        }

        var currency = await _context.TenantBrandings
            .AsNoTracking()
            .IgnoreQueryFilters()
            .Where(b => b.TenantId == tenantId)
            .Select(b => b.Currency)
            .FirstOrDefaultAsync(cancellationToken) ?? "EGP";

        var timezone = await _context.TenantSettings
            .AsNoTracking()
            .IgnoreQueryFilters()
            .Where(s => s.TenantId == tenantId)
            .Select(s => s.Timezone)
            .FirstOrDefaultAsync(cancellationToken) ?? "Africa/Cairo";

        return new StorePreferencesDto(currency, timezone);
    }
}
