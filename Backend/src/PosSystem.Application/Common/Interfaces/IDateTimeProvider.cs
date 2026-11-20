namespace PosSystem.Application.Common.Interfaces;

/// <summary>
/// Abstraction for clock time to allow deterministic testing.
/// </summary>
public interface IDateTimeProvider
{
    DateTime UtcNow { get; }
}
