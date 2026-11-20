using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Settings.DTOs;

namespace PosSystem.Application.Features.Settings.Queries;

public record GetAutoLockSettingQuery : IRequest<AutoLockSettingDto>;

public class GetAutoLockSettingQueryHandler : IRequestHandler<GetAutoLockSettingQuery, AutoLockSettingDto>
{
    private readonly IApplicationDbContext _context;

    public GetAutoLockSettingQueryHandler(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<AutoLockSettingDto> Handle(GetAutoLockSettingQuery request, CancellationToken cancellationToken)
    {
        var authSetting = await _context.SystemAuthSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(cancellationToken);

        var minutes = authSetting?.AutoLockTimeoutMinutes ?? 10;
        return new AutoLockSettingDto(minutes);
    }
}
