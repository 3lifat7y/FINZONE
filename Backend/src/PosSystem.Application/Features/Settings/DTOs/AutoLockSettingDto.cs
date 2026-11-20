namespace PosSystem.Application.Features.Settings.DTOs;

public record AutoLockSettingDto(int AutoLockTimeoutMinutes);
public record UpdateAutoLockSettingRequest(int AutoLockTimeoutMinutes);
