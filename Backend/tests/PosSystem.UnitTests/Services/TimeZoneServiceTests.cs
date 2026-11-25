using FluentAssertions;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Services;

public class TimeZoneServiceTests
{
    private readonly TimeZoneService _service = new();

    [Fact]
    public void GetCairoTimeZone_ShouldReturnValidCairoTimeZone()
    {
        var zone = _service.GetCairoTimeZone();
        zone.Should().NotBeNull();
        zone.Id.Should().Match(id => id == "Egypt Standard Time" || id == "Africa/Cairo");
    }

    [Fact]
    public void GetCairoPeriodUtcRange_Daily_ShouldReturn24HourHalfOpenRange()
    {
        var (startUtc, endUtc) = _service.GetCairoPeriodUtcRange("daily", "2026-11-05", null, null, null, null);

        endUtc.Should().BeAfter(startUtc);
        (endUtc - startUtc).TotalHours.Should().Be(24);
    }

    [Fact]
    public void GetCairoPeriodUtcRange_Weekly_ShouldReturn7DaysRange()
    {
        var (startUtc, endUtc) = _service.GetCairoPeriodUtcRange("weekly", null, "2026-11-01", null, null, null);

        (endUtc - startUtc).TotalDays.Should().Be(7);
    }

    [Fact]
    public void GetCairoPeriodUtcRange_Monthly_ShouldReturnExactMonthSpan()
    {
        var (startUtc, endUtc) = _service.GetCairoPeriodUtcRange("monthly", null, null, null, 2026, 11);

        // November has 30 days
        (endUtc - startUtc).TotalDays.Should().Be(30);
    }

    [Fact]
    public void GetCairoPeriodUtcRange_Custom_ShouldCoverFullInterval()
    {
        var (startUtc, endUtc) = _service.GetCairoPeriodUtcRange("custom", null, "2026-11-01", "2026-11-05", null, null);

        // 1st to 5th inclusive = 5 full days
        (endUtc - startUtc).TotalDays.Should().Be(5);
    }

    [Fact]
    public void GetCairoPeriodUtcRange_WhenEndDateBeforeStartDate_ShouldThrow()
    {
        var act = () => _service.GetCairoPeriodUtcRange("custom", null, "2026-11-05", "2026-11-01", null, null);

        act.Should().Throw<BusinessRuleValidationException>()
            .WithMessage("*EndDate must be on or after StartDate*");
    }

    [Fact]
    public void GetCairoPeriodUtcRange_WhenUnsupportedPeriod_ShouldThrow()
    {
        var act = () => _service.GetCairoPeriodUtcRange("yearly", null, null, null, null, null);

        act.Should().Throw<BusinessRuleValidationException>()
            .WithMessage("*is not supported*");
    }

    [Theory]
    [InlineData("Asia/Riyadh")]
    [InlineData("UTC")]
    [InlineData("Africa/Cairo")]
    public void ResolveTimeZone_ShouldResolveSupportedIanaTimeZones(string timeZoneId)
    {
        var zone = _service.ResolveTimeZone(timeZoneId);
        zone.Should().NotBeNull();
    }
}
