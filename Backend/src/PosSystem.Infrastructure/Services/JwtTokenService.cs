using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Services;

public class JwtTokenService : IJwtTokenService
{
    private readonly IConfiguration _configuration;
    private readonly IDateTimeProvider _dateTimeProvider;

    public JwtTokenService(IConfiguration configuration, IDateTimeProvider dateTimeProvider)
    {
        _configuration = configuration;
        _dateTimeProvider = dateTimeProvider;
    }

    public (string Token, DateTime ExpiresAtUtc) GenerateSystemToken(AppUser? adminUser = null, Guid? tenantId = null)
    {
        var fullName = adminUser?.FullName ?? "المدير العام";
        var phone = adminUser?.PhoneNumber ?? "01004799796";
        var id = adminUser?.Id ?? 1;
        return GenerateToken(id, "System", fullName, phone, Roles.Admin, Sections.All, tenantId);
    }

    public (string Token, DateTime ExpiresAtUtc) GenerateToken(AppUser user, IEnumerable<string>? sections = null, Guid? tenantId = null)
    {
        var sectionList = sections?.ToList() ?? (user.Role == Roles.Admin
            ? Sections.All.ToList()
            : user.SectionPermissions.Select(p => p.SectionKey).ToList());

        return GenerateToken(user.Id, user.Username, user.FullName, user.PhoneNumber, user.Role, sectionList, tenantId);
    }

    private (string Token, DateTime ExpiresAtUtc) GenerateToken(
        int userId,
        string username,
        string fullName,
        string phoneNumber,
        string role,
        IEnumerable<string> sections,
        Guid? tenantId = null)
    {
        var secretKey = _configuration["Jwt:SecretKey"] ?? "YounesPerfumesAndCosmeticsPOSDefaultDevSecretKey20261105!";
        var issuer = _configuration["Jwt:Issuer"] ?? "PosSystem.Api";
        var audience = _configuration["Jwt:Audience"] ?? "PosSystem.Client";
        var expiryHours = int.TryParse(_configuration["Jwt:ExpiryHours"], out var hours) ? hours : 12;

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secretKey));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var expiresAtUtc = _dateTimeProvider.UtcNow.AddHours(expiryHours);

        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, userId.ToString()),
            new(ClaimTypes.Name, string.IsNullOrWhiteSpace(fullName) ? username : fullName),
            new("username", username),
            new(ClaimTypes.Role, role),
            new(ClaimTypes.MobilePhone, phoneNumber ?? string.Empty),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
        };

        if (tenantId.HasValue && tenantId.Value != Guid.Empty)
        {
            claims.Add(new Claim("tenant_id", tenantId.Value.ToString()));
        }
        else if (Guid.TryParse(_configuration["Tenancy:DefaultTenantId"], out var defaultTenantId))
        {
            claims.Add(new Claim("tenant_id", defaultTenantId.ToString()));
        }

        foreach (var section in sections)
        {
            claims.Add(new Claim("section", section));
        }

        var tokenDescriptor = new SecurityTokenDescriptor
        {
            Subject = new ClaimsIdentity(claims),
            Expires = expiresAtUtc,
            Issuer = issuer,
            Audience = audience,
            SigningCredentials = credentials
        };

        var tokenHandler = new JwtSecurityTokenHandler();
        var token = tokenHandler.CreateToken(tokenDescriptor);

        return (tokenHandler.WriteToken(token), expiresAtUtc);
    }
}
