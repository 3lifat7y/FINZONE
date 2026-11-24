namespace PosSystem.Application.Common.Interfaces;

/// <summary>
/// Service contract for personal 4-to-6 digit PIN validation, cryptographic hashing, and constant-time verification.
/// Uses PBKDF2-HMAC-SHA512 with 220,000 iterations and external versioned pepper.
/// </summary>
public interface IPersonalPinService
{
    string CurrentPepperVersion { get; }

    string NormalizeAndValidatePin(string rawPin, bool enforceStrength = false);

    (string PinHash, string PinSalt, string PepperVersion) HashPin(string normalizedPin, string? pepperVersion = null);

    bool VerifyPin(string candidatePin, string storedHash, string storedSalt, string storedPepperVersion, int iterations = 220000);

    void ExecuteDummyVerification();
}
