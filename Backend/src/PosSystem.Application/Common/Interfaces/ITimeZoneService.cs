namespace PosSystem.Application.Common.Interfaces;

public interface ITimeZoneService
{
    TimeZoneInfo GetCairoTimeZone();
    TimeZoneInfo ResolveTimeZone(string? timeZoneId);
    DateTime ConvertToCairoLocal(DateTime utcDateTime);
    string FormatCairoLocal(DateTime utcDateTime, string format = "yyyy-MM-dd hh:mm tt");
    (DateTime StartUtc, DateTime EndUtc) GetCairoPeriodUtcRange(
        string? period,
        string? date,
        string? startDate,
        string? endDate,
        int? year,
        int? month);
}
