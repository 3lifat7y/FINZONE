namespace PosSystem.Application.Common.Interfaces;

/// <summary>
/// Provides read access to the configured initial Super Admin credentials
/// sourced from the hosting environment variables (ADMIN_PHONE_NUMBER and ADMIN_PASSWORD).
/// </summary>
public interface IAdminConfiguration
{
    string? AdminPhoneNumber { get; }
    string? AdminPassword { get; }
}
