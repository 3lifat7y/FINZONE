using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Settings.DTOs;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Application.Features.Settings.Commands;

public record UpdateStorePreferencesCommand(string Currency, string Timezone) : IRequest<StorePreferencesDto>;

public class UpdateStorePreferencesCommandHandler : IRequestHandler<UpdateStorePreferencesCommand, StorePreferencesDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ITenantContext _tenantContext;

    public UpdateStorePreferencesCommandHandler(IApplicationDbContext context, ITenantContext tenantContext)
    {
        _context = context;
        _tenantContext = tenantContext;
    }

    public async Task<StorePreferencesDto> Handle(UpdateStorePreferencesCommand request, CancellationToken cancellationToken)
    {
        var tenantId = _tenantContext.TenantId ?? Guid.Empty;
        if (tenantId == Guid.Empty)
        {
            throw new BusinessRuleValidationException("TENANT_REQUIRED", "يجب تحديد المتجر النشط أولاً.");
        }

        var normalizedCurrency = string.IsNullOrWhiteSpace(request.Currency)
            ? "EGP"
            : request.Currency.Trim().ToUpperInvariant();

        if (normalizedCurrency.Length < 2 || normalizedCurrency.Length > 10)
        {
            throw new BusinessRuleValidationException("INVALID_CURRENCY", "رمز العملة غير صالح.");
        }

        var normalizedTimezone = string.IsNullOrWhiteSpace(request.Timezone)
            ? "Africa/Cairo"
            : request.Timezone.Trim();

        if (!TimeZoneInfo.TryFindSystemTimeZoneById(normalizedTimezone, out _) &&
            !TimeZoneInfo.TryConvertIanaIdToWindowsId(normalizedTimezone, out _))
        {
            throw new BusinessRuleValidationException("INVALID_TIMEZONE", "المنطقة الزمنية المحددة غير صالحة.");
        }

        var branding = await _context.TenantBrandings
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(b => b.TenantId == tenantId, cancellationToken);

        if (branding != null)
        {
            branding.UpdateBranding(
                branding.StoreName,
                normalizedCurrency,
                branding.LogoUrl,
                branding.ReceiptHeader,
                branding.ReceiptFooter,
                branding.PrimaryColor,
                branding.AccentColor);
        }
        else
        {
            var tenant = await _context.Tenants
                .AsNoTracking()
                .IgnoreQueryFilters()
                .FirstOrDefaultAsync(t => t.Id == tenantId, cancellationToken);

            branding = new TenantBranding(tenantId, tenant?.Name ?? "Store", normalizedCurrency);
            await _context.TenantBrandings.AddAsync(branding, cancellationToken);
        }

        var setting = await _context.TenantSettings
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(s => s.TenantId == tenantId, cancellationToken);

        if (setting != null)
        {
            setting.UpdateSettings(
                normalizedTimezone,
                setting.AutoLockDurationSeconds,
                setting.ThermalPrinterWidthMm,
                setting.IndustrySettingsJson);
        }
        else
        {
            setting = new TenantSetting(tenantId, normalizedTimezone);
            await _context.TenantSettings.AddAsync(setting, cancellationToken);
        }

        await _context.SaveChangesAsync(cancellationToken);

        return new StorePreferencesDto(branding.Currency, setting.Timezone);
    }
}
