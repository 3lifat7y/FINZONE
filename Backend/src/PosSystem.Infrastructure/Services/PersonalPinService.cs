using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Infrastructure.Services;

public class PersonalPinService : IPersonalPinService
{
    private readonly IConfiguration _configuration;
    private readonly IHostEnvironment _environment;

    // Fallback pepper key for non-production environments (Testing, Development)
    private const string DefaultDevTestingPepperV1 = "FinzoneDevTestingPinPepperSecret20261121!V1Key32BytesLong";

    public PersonalPinService(IConfiguration configuration, IHostEnvironment environment)
    {
        _configuration = configuration;
        _environment = environment;
    }

    public string CurrentPepperVersion =>
        Environment.GetEnvironmentVariable("FINZONE_PIN_PEPPER_CURRENT")
        ?? _configuration["Authentication:PinPepper:Current"]
        ?? "v1";

    public string NormalizeAndValidatePin(string rawPin, bool enforceStrength = true)
    {
        if (string.IsNullOrEmpty(rawPin))
        {
            throw new BusinessRuleValidationException("INVALID_PIN_LENGTH", "PIN must be between 4 and 6 decimal digits.");
        }

        // Check for any whitespace (internal, leading, or trailing)
        if (rawPin.Any(char.IsWhiteSpace))
        {
            throw new BusinessRuleValidationException("INVALID_PIN_CHARACTERS", "PIN cannot contain whitespace characters.");
        }

        var trimmed = rawPin.Trim();

        // Normalize Eastern Arabic numerals (٠-٩) and Arabic-Indic / Persian numerals (۰-۹) to standard ASCII 0-9
        var sb = new StringBuilder(trimmed.Length);
        foreach (var ch in trimmed)
        {
            if (ch >= '0' && ch <= '9')
            {
                sb.Append(ch);
            }
            else if (ch >= '\u0660' && ch <= '\u0669') // Eastern Arabic (0660 = ٠)
            {
                sb.Append((char)('0' + (ch - '\u0660')));
            }
            else if (ch >= '\u06F0' && ch <= '\u06F9') // Persian / Arabic-Indic (06F0 = ۰)
            {
                sb.Append((char)('0' + (ch - '\u06F0')));
            }
            else
            {
                throw new BusinessRuleValidationException("INVALID_PIN_CHARACTERS", "PIN must contain only decimal digits.");
            }
        }

        var normalized = sb.ToString();

        // Must be between 4 and 6 decimal digits
        if (normalized.Length < 4 || normalized.Length > 6)
        {
            throw new BusinessRuleValidationException("INVALID_PIN_LENGTH", "PIN must be between 4 and 6 decimal digits.");
        }

        if (enforceStrength)
        {
            // Anti-pattern 1: Reject identical repeating digits (e.g., "1111", "00000", "999999")
            if (normalized.Distinct().Count() == 1)
            {
                throw new BusinessRuleValidationException("WEAK_PIN_REPEATING_DIGITS", "PIN cannot consist of all identical digits.");
            }

            // Anti-pattern 2: Reject ascending or descending sequential digits (e.g., "1234", "4321", "12345", "654321")
            const string ascSeq = "0123456789";
            const string descSeq = "9876543210";
            if (ascSeq.Contains(normalized) || descSeq.Contains(normalized))
            {
                throw new BusinessRuleValidationException("WEAK_PIN_SEQUENTIAL", "PIN cannot be an obvious ascending or descending sequence.");
            }

            // Anti-pattern 3: Reject repeating pattern sequences (e.g., "1212", "121212", "123123")
            if (normalized.Length == 4 && normalized.Substring(0, 2) == normalized.Substring(2, 2))
            {
                throw new BusinessRuleValidationException("WEAK_PIN_REPEATING_PATTERN", "PIN cannot consist of repeating patterns.");
            }
            if (normalized.Length == 6 &&
                ((normalized.Substring(0, 2) == normalized.Substring(2, 2) && normalized.Substring(0, 2) == normalized.Substring(4, 2)) ||
                 normalized.Substring(0, 3) == normalized.Substring(3, 3)))
            {
                throw new BusinessRuleValidationException("WEAK_PIN_REPEATING_PATTERN", "PIN cannot consist of repeating patterns.");
            }
        }

        return normalized;
    }

    public (string PinHash, string PinSalt, string PepperVersion) HashPin(string normalizedPin, string? pepperVersion = null)
    {
        var targetVersion = pepperVersion ?? CurrentPepperVersion;
        var pepperKey = GetPepperSecret(targetVersion);

        // Stage 1: UTF-8 encoding of normalized 4-digit PIN
        byte[] pinBytes = Encoding.UTF8.GetBytes(normalizedPin);

        // Stage 2: Pepper application via HMAC-SHA512
        byte[] pepperBytes = Encoding.UTF8.GetBytes(pepperKey);
        byte[] pepperedInput;
        using (var hmac = new HMACSHA512(pepperBytes))
        {
            pepperedInput = hmac.ComputeHash(pinBytes); // 64 bytes
        }

        // Stage 3: Salt Generation (128-bit cryptographic salt = 16 bytes)
        byte[] saltBytes = RandomNumberGenerator.GetBytes(16);

        // Stage 4: PBKDF2-HMAC-SHA512 with 220,000 iterations and 32 bytes derived key length
        byte[] derivedKey = Rfc2898DeriveBytes.Pbkdf2(
            pepperedInput,
            saltBytes,
            220000,
            HashAlgorithmName.SHA512,
            32);

        // Stage 5: Output Base64 encoding
        string pinHash = Convert.ToBase64String(derivedKey);
        string pinSalt = Convert.ToBase64String(saltBytes);

        return (pinHash, pinSalt, targetVersion);
    }

    public bool VerifyPin(string candidatePin, string storedHash, string storedSalt, string storedPepperVersion, int iterations = 220000)
    {
        if (string.IsNullOrEmpty(candidatePin) || string.IsNullOrEmpty(storedHash) || string.IsNullOrEmpty(storedSalt))
        {
            ExecuteDummyVerification();
            return false;
        }

        string normalizedCandidate;
        try
        {
            normalizedCandidate = NormalizeAndValidatePin(candidatePin, enforceStrength: false);
        }
        catch (BusinessRuleValidationException)
        {
            ExecuteDummyVerification();
            return false;
        }

        var pepperKey = GetPepperSecret(storedPepperVersion);

        byte[] pinBytes = Encoding.UTF8.GetBytes(normalizedCandidate);
        byte[] pepperBytes = Encoding.UTF8.GetBytes(pepperKey);
        byte[] pepperedInput;
        using (var hmac = new HMACSHA512(pepperBytes))
        {
            pepperedInput = hmac.ComputeHash(pinBytes);
        }

        byte[] saltBytes;
        byte[] expectedHashBytes;
        try
        {
            saltBytes = Convert.FromBase64String(storedSalt);
            expectedHashBytes = Convert.FromBase64String(storedHash);
        }
        catch (FormatException)
        {
            ExecuteDummyVerification();
            return false;
        }

        byte[] candidateDerived = Rfc2898DeriveBytes.Pbkdf2(
            pepperedInput,
            saltBytes,
            iterations,
            HashAlgorithmName.SHA512,
            expectedHashBytes.Length);

        // Constant-time comparison
        return CryptographicOperations.FixedTimeEquals(candidateDerived, expectedHashBytes);
    }

    public void ExecuteDummyVerification()
    {
        // Dummy PBKDF2 execution to mitigate timing enumeration side channels
        byte[] dummyInput = new byte[64];
        byte[] dummySalt = new byte[16];
        Rfc2898DeriveBytes.Pbkdf2(dummyInput, dummySalt, 1000, HashAlgorithmName.SHA512, 32);
    }

    private string GetPepperSecret(string pepperVersion)
    {
        var envVarName = $"FINZONE_PIN_PEPPER_{pepperVersion.ToUpperInvariant()}";
        var pepper = Environment.GetEnvironmentVariable(envVarName)
            ?? _configuration[$"Authentication:PinPepper:{pepperVersion}"];

        if (!string.IsNullOrWhiteSpace(pepper))
        {
            return pepper;
        }

        // If in non-production, fallback to DefaultDevTestingPepper
        if (!_environment.IsProduction())
        {
            return DefaultDevTestingPepperV1;
        }

        // Production MUST fail-closed with 503
        throw new PepperProviderUnavailableException(pepperVersion, $"PIN pepper version '{pepperVersion}' is unavailable.");
    }
}
