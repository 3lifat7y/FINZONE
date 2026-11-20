using Microsoft.Extensions.Configuration;
using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Infrastructure.Services;

/// <summary>
/// Sourced directly from hosting environment variables:
/// ADMIN_PHONE_NUMBER and ADMIN_PASSWORD.
/// </summary>
public class AdminConfiguration : IAdminConfiguration
{
    private readonly IConfiguration _configuration;

    public AdminConfiguration(IConfiguration configuration)
    {
        _configuration = configuration;
    }

    public string? AdminPhoneNumber => _configuration["ADMIN_PHONE_NUMBER"];

    public string? AdminPassword => _configuration["ADMIN_PASSWORD"];
}
