using System.Globalization;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Infrastructure.Services;

public class TimeZoneService : ITimeZoneService
{
    private readonly IApplicationDbContext? _context;
    private readonly ITenantContext? _tenantContext;
    private readonly TimeZoneInfo _defaultCairoTimeZone;
    private Guid? _cachedTenantId;
    private TimeZoneInfo? _cachedTenantTimeZone;

    public TimeZoneService(
        IApplicationDbContext? context = null,
        ITenantContext? tenantContext = null)
    {
        _context = context;
        _tenantContext = tenantContext;
        _defaultCairoTimeZone = FindTimeZoneOrDefault("Africa/Cairo", "Egypt Standard Time");
    }

    public TimeZoneInfo GetCairoTimeZone()
    {
        var tenantId = _tenantContext?.TenantId ?? Guid.Empty;
        if (tenantId == Guid.Empty || _context == null)
        {
            return _defaultCairoTimeZone;
        }

        if (_cachedTenantId == tenantId && _cachedTenantTimeZone != null)
        {
            return _cachedTenantTimeZone;
        }

        var configuredTz = _context.TenantSettings
            .AsNoTracking()
            .IgnoreQueryFilters()
            .Where(s => s.TenantId == tenantId)
            .Select(s => s.Timezone)
            .FirstOrDefault();

        var resolved = ResolveTimeZone(configuredTz);
        _cachedTenantId = tenantId;
        _cachedTenantTimeZone = resolved;
        return resolved;
    }

    public TimeZoneInfo ResolveTimeZone(string? timeZoneId)
    {
        if (string.IsNullOrWhiteSpace(timeZoneId))
        {
            return _defaultCairoTimeZone;
        }

        var trimmed = timeZoneId.Trim();
        if (TimeZoneInfo.TryFindSystemTimeZoneById(trimmed, out var tz))
        {
            return tz;
        }

        if (TimeZoneInfo.TryConvertIanaIdToWindowsId(trimmed, out var windowsId) &&
            TimeZoneInfo.TryFindSystemTimeZoneById(windowsId, out tz))
        {
            return tz;
        }

        if (TimeZoneInfo.TryConvertWindowsIdToIanaId(trimmed, out var ianaId) &&
            TimeZoneInfo.TryFindSystemTimeZoneById(ianaId, out tz))
        {
            return tz;
        }

        return _defaultCairoTimeZone;
    }

    private static TimeZoneInfo FindTimeZoneOrDefault(string primaryId, string fallbackId)
    {
        if (TimeZoneInfo.TryFindSystemTimeZoneById(primaryId, out var tz))
        {
            return tz;
        }
        if (TimeZoneInfo.TryFindSystemTimeZoneById(fallbackId, out tz))
        {
            return tz;
        }
        return TimeZoneInfo.Utc;
    }

    public DateTime ConvertToCairoLocal(DateTime utcDateTime)
    {
        return TimeZoneInfo.ConvertTimeFromUtc(utcDateTime, GetCairoTimeZone());
    }

    public string FormatCairoLocal(DateTime utcDateTime, string format = "yyyy-MM-dd hh:mm tt")
    {
        var local = ConvertToCairoLocal(utcDateTime);
        return local.ToString(format, CultureInfo.InvariantCulture);
    }

    public (DateTime StartUtc, DateTime EndUtc) GetCairoPeriodUtcRange(
        string? period,
        string? date,
        string? startDate,
        string? endDate,
        int? year,
        int? month)
    {
        var activeZone = GetCairoTimeZone();
        var cairoNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, activeZone);
        var normPeriod = (period ?? "daily").Trim().ToLowerInvariant();

        DateTime startLocal;
        DateTime endLocal;

        switch (normPeriod)
        {
            case "daily":
                DateTime targetDate;
                if (!string.IsNullOrWhiteSpace(date))
                {
                    if (!DateTime.TryParseExact(date.Trim(), new[] { "yyyy-MM-dd", "yyyy/MM/dd" }, CultureInfo.InvariantCulture, DateTimeStyles.None, out targetDate))
                    {
                        throw new BusinessRuleValidationException("INVALID_DATE_FORMAT", "Date must be in yyyy-MM-dd format.");
                    }
                }
                else
                {
                    targetDate = cairoNow.Date;
                }
                startLocal = targetDate.Date;
                endLocal = startLocal.AddDays(1);
                break;

            case "weekly":
                DateTime weekStart;
                if (!string.IsNullOrWhiteSpace(startDate))
                {
                    if (!DateTime.TryParseExact(startDate.Trim(), new[] { "yyyy-MM-dd", "yyyy/MM/dd" }, CultureInfo.InvariantCulture, DateTimeStyles.None, out weekStart))
                    {
                        throw new BusinessRuleValidationException("INVALID_DATE_FORMAT", "StartDate must be in yyyy-MM-dd format.");
                    }
                }
                else
                {
                    weekStart = cairoNow.Date.AddDays(-7);
                }
                startLocal = weekStart.Date;
                endLocal = startLocal.AddDays(7);
                break;

            case "monthly":
                var targetYear = year ?? cairoNow.Year;
                var targetMonth = month ?? cairoNow.Month;
                if (targetMonth < 1 || targetMonth > 12)
                {
                    throw new BusinessRuleValidationException("INVALID_MONTH", "Month must be between 1 and 12.");
                }
                startLocal = new DateTime(targetYear, targetMonth, 1, 0, 0, 0, DateTimeKind.Unspecified);
                endLocal = startLocal.AddMonths(1);
                break;

            case "custom":
                if (string.IsNullOrWhiteSpace(startDate) || string.IsNullOrWhiteSpace(endDate))
                {
                    throw new BusinessRuleValidationException("CUSTOM_RANGE_REQUIRED", "Both startDate and endDate are required for custom period.");
                }

                if (!DateTime.TryParseExact(startDate.Trim(), new[] { "yyyy-MM-dd", "yyyy/MM/dd" }, CultureInfo.InvariantCulture, DateTimeStyles.None, out var customStart))
                {
                    throw new BusinessRuleValidationException("INVALID_START_DATE", "StartDate must be in yyyy-MM-dd format.");
                }

                if (!DateTime.TryParseExact(endDate.Trim(), new[] { "yyyy-MM-dd", "yyyy/MM/dd" }, CultureInfo.InvariantCulture, DateTimeStyles.None, out var customEnd))
                {
                    throw new BusinessRuleValidationException("INVALID_END_DATE", "EndDate must be in yyyy-MM-dd format.");
                }

                if (customEnd < customStart)
                {
                    throw new BusinessRuleValidationException("INVALID_DATE_RANGE", "EndDate must be on or after StartDate.");
                }

                startLocal = customStart.Date;
                endLocal = customEnd.Date.AddDays(1);
                break;

            default:
                throw new BusinessRuleValidationException("UNSUPPORTED_PERIOD", $"Period '{period}' is not supported. Supported periods: daily, weekly, monthly, custom.");
        }

        var startUtc = TimeZoneInfo.ConvertTimeToUtc(startLocal, activeZone);
        var endUtc = TimeZoneInfo.ConvertTimeToUtc(endLocal, activeZone);

        return (startUtc, endUtc);
    }
}
