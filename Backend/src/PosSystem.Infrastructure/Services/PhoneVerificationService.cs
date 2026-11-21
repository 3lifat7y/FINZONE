using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Services;

public class PhoneVerificationService : IPhoneVerificationService
{
    private readonly IApplicationDbContext _context;
    private readonly IHostEnvironment _environment;
    private readonly IConfiguration _configuration;
    private readonly ILogger<PhoneVerificationService> _logger;

    private class OtpRecord
    {
        public string Code { get; set; } = string.Empty;
        public DateTime ExpiresAtUtc { get; set; }
        public int AttemptCount { get; set; }
        public DateTime LastRequestedAtUtc { get; set; }
        public List<DateTime> RequestTimestampsUtc { get; set; } = [];
    }

    private class IssuedTokenRecord
    {
        public string PhoneNumber { get; set; } = string.Empty;
        public DateTime ExpiresAtUtc { get; set; }
        public bool IsConsumed { get; set; }
    }

    // In-memory thread-safe state (suitable for single node / dev / test, extensible to Redis in multi-instance)
    private static readonly ConcurrentDictionary<string, OtpRecord> OtpStorage = new();
    private static readonly ConcurrentDictionary<string, IssuedTokenRecord> TokenStorage = new();

    private readonly byte[] _hmacSecretKey;

    public PhoneVerificationService(
        IApplicationDbContext context,
        IHostEnvironment environment,
        IConfiguration configuration,
        ILogger<PhoneVerificationService> logger)
    {
        _context = context;
        _environment = environment;
        _configuration = configuration;
        _logger = logger;

        var configuredSecret = _configuration["JWT_SECRET_KEY"] ?? "finzone_otp_verification_secret_key_default_2026_phase06";
        _hmacSecretKey = Encoding.UTF8.GetBytes(configuredSecret.PadRight(32));
    }

    public async Task<OtpRequestResultDto> RequestVerificationCodeAsync(string phoneNumber, string? clientIp, CancellationToken ct = default)
    {
        var normalizedPhone = AppUser.NormalizePhoneNumber(phoneNumber);
        if (string.IsNullOrWhiteSpace(normalizedPhone))
        {
            return new OtpRequestResultDto
            {
                Success = false,
                Message = "رقم الهاتف غير صالح.",
                ErrorCode = "INVALID_PHONE_NUMBER"
            };
        }

        var now = DateTime.UtcNow;

        var record = OtpStorage.GetOrAdd(normalizedPhone, _ => new OtpRecord());
        lock (record)
        {
            // Clean up requests older than 10 minutes
            record.RequestTimestampsUtc.RemoveAll(t => (now - t).TotalMinutes > 10);

            // Rate limit 1: Cooldown (60 seconds)
            if (record.RequestTimestampsUtc.Count > 0)
            {
                var timeSinceLast = (now - record.LastRequestedAtUtc).TotalSeconds;
                if (timeSinceLast < 60)
                {
                    var remaining = (int)Math.Ceiling(60 - timeSinceLast);
                    _logger.LogWarning("OTP request rate limit hit (cooldown) for phone hash {PhoneHash} from IP {Ip}. Remaining: {Remaining}s",
                        HashPhoneForLog(normalizedPhone), clientIp, remaining);

                    return new OtpRequestResultDto
                    {
                        Success = false,
                        Message = $"يرجى الانتظار {remaining} ثانية قبل إعادة طلب رمز التحقق.",
                        ErrorCode = "OTP_COOLDOWN_ACTIVE",
                        CooldownSeconds = remaining
                    };
                }
            }

            // Rate limit 2: Max 3 requests per 10 minutes
            if (record.RequestTimestampsUtc.Count >= 3)
            {
                _logger.LogWarning("OTP request rate limit hit (max volume: 3/10m) for phone hash {PhoneHash} from IP {Ip}",
                    HashPhoneForLog(normalizedPhone), clientIp);

                return new OtpRequestResultDto
                {
                    Success = false,
                    Message = "تم تجاوز الحد الأقصى لطلبات التحقق. يرجى المحاولة بعد 10 دقائق.",
                    ErrorCode = "OTP_RATE_LIMIT_EXCEEDED",
                    CooldownSeconds = 600
                };
            }

            // Generate OTP code
            string code;
            var isMockAllowed = !_environment.IsProduction() &&
                (_environment.IsDevelopment() || _environment.EnvironmentName == "Testing" || _configuration.GetValue<bool>("USE_MOCK_OTP", false));

            if (isMockAllowed)
            {
                code = "123456"; // DEC-P06-01: Approved mock OTP in Dev/Test
            }
            else
            {
                code = RandomNumberGenerator.GetInt32(100000, 1000000).ToString();
            }

            record.Code = code;
            record.ExpiresAtUtc = now.AddMinutes(5);
            record.AttemptCount = 0;
            record.LastRequestedAtUtc = now;
            record.RequestTimestampsUtc.Add(now);
        }

        _logger.LogInformation("OTP requested for phone hash {PhoneHash} from IP {Ip}. Code expires at {ExpiresAtUtc}",
            HashPhoneForLog(normalizedPhone), clientIp, record.ExpiresAtUtc);

        // Uniform generic response to prevent phone enumeration
        return new OtpRequestResultDto
        {
            Success = true,
            Message = "تم إرسال رمز التحقق بنجاح في حال كان الرقم صالحاً.",
            ExpiresInSeconds = 300,
            CooldownSeconds = 60
        };
    }

    public async Task<OtpVerificationResultDto> VerifyCodeAsync(string phoneNumber, string candidateCode, CancellationToken ct = default)
    {
        var normalizedPhone = AppUser.NormalizePhoneNumber(phoneNumber);
        if (string.IsNullOrWhiteSpace(normalizedPhone))
        {
            return new OtpVerificationResultDto
            {
                Success = false,
                Message = "رقم الهاتف غير صالح.",
                ErrorCode = "INVALID_PHONE_NUMBER"
            };
        }

        if (string.IsNullOrWhiteSpace(candidateCode) || candidateCode.Trim().Length != 6)
        {
            return new OtpVerificationResultDto
            {
                Success = false,
                Message = "رمز التحقق يجب أن يتكون من 6 أرقام.",
                ErrorCode = "INVALID_CODE_FORMAT"
            };
        }

        var normalizedCandidate = candidateCode.Trim();

        if (!OtpStorage.TryGetValue(normalizedPhone, out var record))
        {
            return new OtpVerificationResultDto
            {
                Success = false,
                Message = "لم يتم طلب رمز تحقق لهذا الرقم أو انتهت صلاحيته.",
                ErrorCode = "OTP_NOT_FOUND"
            };
        }

        var now = DateTime.UtcNow;
        lock (record)
        {
            if (now > record.ExpiresAtUtc)
            {
                OtpStorage.TryRemove(normalizedPhone, out _);
                return new OtpVerificationResultDto
                {
                    Success = false,
                    Message = "انتهت صلاحية رمز التحقق. يرجى طلب رمز جديد.",
                    ErrorCode = "OTP_EXPIRED"
                };
            }

            if (record.AttemptCount >= 5)
            {
                OtpStorage.TryRemove(normalizedPhone, out _);
                _logger.LogWarning("OTP burned due to max attempts exceeded for phone hash {PhoneHash}.", HashPhoneForLog(normalizedPhone));
                return new OtpVerificationResultDto
                {
                    Success = false,
                    Message = "تم تجاوز الحد الأقصى للمحاولات وتم إبطال الرمز.",
                    ErrorCode = "MAX_ATTEMPTS_EXCEEDED"
                };
            }

            if (!CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(record.Code), Encoding.UTF8.GetBytes(normalizedCandidate)))
            {
                record.AttemptCount++;
                if (record.AttemptCount >= 5)
                {
                    OtpStorage.TryRemove(normalizedPhone, out _);
                    _logger.LogWarning("OTP burned on 5th failed attempt for phone hash {PhoneHash}.", HashPhoneForLog(normalizedPhone));
                    return new OtpVerificationResultDto
                    {
                        Success = false,
                        Message = "تم تجاوز الحد الأقصى للمحاولات وتم إبطال الرمز.",
                        ErrorCode = "MAX_ATTEMPTS_EXCEEDED"
                    };
                }

                return new OtpVerificationResultDto
                {
                    Success = false,
                    Message = $"رمز التحقق غير صحيح. المحاولات المتبقية: {5 - record.AttemptCount}",
                    ErrorCode = "INVALID_CODE"
                };
            }

            // Correct code! Burn OTP immediately
            OtpStorage.TryRemove(normalizedPhone, out _);
        }

        // Account detection: Disclosed only after successful OTP verification (DEC-P06-02)
        var existingUser = await _context.AppUsers
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(u => u.PhoneNumber == normalizedPhone, ct);

        // Generate cryptographically signed verification token (15 mins TTL)
        var token = IssueVerificationToken(normalizedPhone);

        _logger.LogInformation("OTP successfully verified for phone hash {PhoneHash}. Existing user: {Exists}",
            HashPhoneForLog(normalizedPhone), existingUser != null);

        return new OtpVerificationResultDto
        {
            Success = true,
            VerificationToken = token,
            AccountExists = existingUser != null,
            ExistingUserName = existingUser?.FullName,
            Message = "تم التحقق من رقم الهاتف بنجاح."
        };
    }

    public bool ValidateVerificationToken(string phoneNumber, string token)
    {
        if (string.IsNullOrWhiteSpace(phoneNumber) || string.IsNullOrWhiteSpace(token))
            return false;

        var normalizedPhone = AppUser.NormalizePhoneNumber(phoneNumber);
        if (!TokenStorage.TryGetValue(token, out var record))
            return false;

        if (record.IsConsumed || DateTime.UtcNow > record.ExpiresAtUtc)
            return false;

        return record.PhoneNumber == normalizedPhone;
    }

    public void ConsumeVerificationToken(string token)
    {
        if (TokenStorage.TryGetValue(token, out var record))
        {
            record.IsConsumed = true;
        }
    }

    private string IssueVerificationToken(string normalizedPhone)
    {
        var rawPayload = $"{normalizedPhone}:{Guid.NewGuid():N}:{DateTimeOffset.UtcNow.ToUnixTimeSeconds()}";
        using var hmac = new HMACSHA256(_hmacSecretKey);
        var signature = Convert.ToBase64String(hmac.ComputeHash(Encoding.UTF8.GetBytes(rawPayload)))
            .Replace("+", "-").Replace("/", "_").Replace("=", "");

        var token = $"{Convert.ToBase64String(Encoding.UTF8.GetBytes(rawPayload)).Replace("+", "-").Replace("/", "_").Replace("=", "")}.{signature}";

        TokenStorage[token] = new IssuedTokenRecord
        {
            PhoneNumber = normalizedPhone,
            ExpiresAtUtc = DateTime.UtcNow.AddMinutes(15),
            IsConsumed = false
        };

        return token;
    }

    private static string HashPhoneForLog(string phone)
    {
        using var sha = SHA256.Create();
        var bytes = sha.ComputeHash(Encoding.UTF8.GetBytes(phone));
        return Convert.ToHexString(bytes)[..12];
    }
}
