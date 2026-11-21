namespace PosSystem.Application.Common.Interfaces;

public class OtpRequestResultDto
{
    public bool Success { get; set; } = true;
    public string Message { get; set; } = string.Empty;
    public int ExpiresInSeconds { get; set; } = 300;
    public int CooldownSeconds { get; set; } = 60;
    public string? ErrorCode { get; set; }
}

public class OtpVerificationResultDto
{
    public bool Success { get; set; }
    public string? VerificationToken { get; set; }
    public bool AccountExists { get; set; }
    public string? ExistingUserName { get; set; }
    public string? Message { get; set; }
    public string? ErrorCode { get; set; }
}

/// <summary>
/// Service abstraction for phone OTP verification and anti-enumeration protection during merchant registration.
/// </summary>
public interface IPhoneVerificationService
{
    Task<OtpRequestResultDto> RequestVerificationCodeAsync(string phoneNumber, string? clientIp, CancellationToken ct = default);
    Task<OtpVerificationResultDto> VerifyCodeAsync(string phoneNumber, string candidateCode, CancellationToken ct = default);
    bool ValidateVerificationToken(string phoneNumber, string token);
    void ConsumeVerificationToken(string token);
}
