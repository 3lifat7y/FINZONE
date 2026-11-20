using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Infrastructure.Services;

/// <summary>
/// Production-grade cryptographic signing service for QZ Tray silent printing.
/// Maintains private signing keys safely in server memory and issues SHA-512 digital signatures.
/// Preserves client workstation certificate trust without unexpected key regeneration.
/// </summary>
public class QzTraySigningService : IQzTraySigningService, IDisposable
{
    private readonly RSA _rsa;
    private readonly X509Certificate2 _certificate;
    private readonly string _certificatePem;
    private readonly string _sha256Fingerprint;
    private readonly string _sha1Thumbprint;
    private readonly ILogger<QzTraySigningService> _logger;
    private bool _disposed;

    private const string DefaultDevCertPassword = "YounesPosQzSecret2026!";

    public QzTraySigningService(IConfiguration configuration, ILogger<QzTraySigningService> logger)
    {
        _logger = logger;

        const string defaultPersistentPath = @"C:\ProgramData\YounesPos\certs\qz-signing.pfx";

        var certPassword = Environment.GetEnvironmentVariable("PRINTING__CERTIFICATEPASSWORD")
            ?? configuration["Printing:CertificatePassword"];

        var isProduction = string.Equals(Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT"), "Production", StringComparison.OrdinalIgnoreCase)
            || string.Equals(configuration["Environment"], "Production", StringComparison.OrdinalIgnoreCase);

        if (string.IsNullOrEmpty(certPassword) && !isProduction)
        {
            certPassword = DefaultDevCertPassword;
        }

        string? base64FailureReason = null;

        // 1. First priority: Load from Base64 configuration / environment variable (cloud-safe, container-safe, IIS-safe)
        var certBase64 = Environment.GetEnvironmentVariable("PRINTING__CERTIFICATEBASE64PFX")
            ?? configuration["Printing:CertificateBase64Pfx"];

        if (!string.IsNullOrWhiteSpace(certBase64))
        {
            try
            {
                var sanitizedBase64 = certBase64.Trim();
                byte[] rawBytes;
                try
                {
                    rawBytes = Convert.FromBase64String(sanitizedBase64);
                }
                catch (FormatException ex)
                {
                    throw new FormatException($"The configured Base64 certificate string is not a valid Base64 encoding: {ex.Message}", ex);
                }

                if (rawBytes.Length == 0)
                {
                    throw new InvalidOperationException("The configured Base64 certificate string decoded to an empty byte array.");
                }

                _certificate = LoadPkcs12Robust(rawBytes, certPassword);
                _rsa = _certificate.GetRSAPrivateKey()
                    ?? throw new InvalidOperationException("Configured Base64 certificate does not contain an RSA private key.");
                _certificatePem = _certificate.ExportCertificatePem();

                ValidateCertificateIntegrity(_certificate, _rsa, _logger, "Base64 Configuration", out _sha256Fingerprint, out _sha1Thumbprint);
                return;
            }
            catch (Exception ex)
            {
                base64FailureReason = $"{ex.GetType().Name}: {ex.Message}";
                _logger.LogError(ex, "Failed to load QZ Tray certificate from Base64 configuration ({Reason}). Falling back to disk paths.", base64FailureReason);
            }
        }

        // 2. Second priority: Load from physical file path on disk (checking persistent and protected directories)
        var configuredPath = configuration["Printing:CertificatePath"];
        var candidatePaths = new List<string>();

        if (!string.IsNullOrWhiteSpace(configuredPath))
        {
            candidatePaths.Add(Path.IsPathRooted(configuredPath) ? configuredPath : Path.Combine(AppContext.BaseDirectory, configuredPath));

            // Also check relative to parent directory if AppContext.BaseDirectory is an IIS subfolder (e.g. wwwroot)
            if (!Path.IsPathRooted(configuredPath))
            {
                try
                {
                    var parentDir = Directory.GetParent(AppContext.BaseDirectory)?.FullName;
                    if (!string.IsNullOrEmpty(parentDir))
                    {
                        candidatePaths.Add(Path.Combine(parentDir, configuredPath));
                    }
                }
                catch
                {
                    // Suppress directory traversal exceptions
                }
            }
        }
        else
        {
            if (!isProduction)
            {
                // In test or local dev environments, prioritize the canonical repository App_Data certs directory
                try
                {
                    var currentDir = new DirectoryInfo(AppContext.BaseDirectory);
                    while (currentDir != null && currentDir.Parent != null)
                    {
                        var devPath1 = Path.Combine(currentDir.FullName, "src", "PosSystem.Api", "App_Data", "certs", "qz-signing.pfx");
                        if (File.Exists(devPath1)) { candidatePaths.Add(devPath1); break; }

                        var devPath2 = Path.Combine(currentDir.FullName, "Backend", "src", "PosSystem.Api", "App_Data", "certs", "qz-signing.pfx");
                        if (File.Exists(devPath2)) { candidatePaths.Add(devPath2); break; }

                        currentDir = currentDir.Parent;
                    }
                }
                catch
                {
                    // Suppress directory traversal exceptions
                }
            }

            // When no explicit path is configured, scan standard protected App_Data conventions
            candidatePaths.Add(Path.Combine(AppContext.BaseDirectory, "App_Data", "certs", "qz-signing.pfx"));

            // Check outside wwwroot if running under IIS wwwroot subfolder
            try
            {
                var parentDir = Directory.GetParent(AppContext.BaseDirectory)?.FullName;
                if (!string.IsNullOrEmpty(parentDir))
                {
                    candidatePaths.Add(Path.Combine(parentDir, "App_Data", "certs", "qz-signing.pfx"));
                }
            }
            catch
            {
                // Suppress directory traversal exceptions
            }

            if (!isProduction)
            {
                candidatePaths.Add(Path.Combine(AppContext.BaseDirectory, "certs", "qz-signing.pfx"));
                candidatePaths.Add(Path.Combine(Directory.GetCurrentDirectory(), "certs", "qz-signing.pfx"));
                candidatePaths.Add(Path.Combine(Directory.GetCurrentDirectory(), "App_Data", "certs", "qz-signing.pfx"));
                candidatePaths.Add(defaultPersistentPath);
            }
        }

        foreach (var resolvedPath in candidatePaths.Distinct())
        {
            if (File.Exists(resolvedPath))
            {
                try
                {
                    _logger.LogInformation("Attempting to load persistent QZ Tray certificate from {CertPath}", resolvedPath);
                    byte[] pfxFileBytes = File.ReadAllBytes(resolvedPath);
                    try
                    {
                        _certificate = LoadPkcs12Robust(pfxFileBytes, certPassword);
                    }
                    catch (CryptographicException) when (!isProduction && certPassword != DefaultDevCertPassword)
                    {
                        _logger.LogWarning("Failed to decrypt certificate at {CertPath} with configured credentials. Attempting fallback development credentials.", resolvedPath);
                        _certificate = LoadPkcs12Robust(pfxFileBytes, DefaultDevCertPassword);
                    }

                    _rsa = _certificate.GetRSAPrivateKey()
                        ?? throw new InvalidOperationException($"Certificate at {resolvedPath} does not contain an RSA private key.");
                    _certificatePem = _certificate.ExportCertificatePem();

                    ValidateCertificateIntegrity(_certificate, _rsa, _logger, resolvedPath, out _sha256Fingerprint, out _sha1Thumbprint);
                    return;
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Failed to load persistent QZ Tray certificate from {CertPath}.", resolvedPath);
                }
            }
        }

        if (isProduction)
        {
            var diagnostics = new StringBuilder();
            diagnostics.AppendLine("CRITICAL: QZ Tray signing certificate could not be loaded from configuration or disk in Production.");
            diagnostics.AppendLine("Dynamic regeneration is disabled in Production to protect client QZ Tray trust.");
            diagnostics.AppendLine($"- Base64 Configured: {(!string.IsNullOrWhiteSpace(certBase64) ? $"Yes (Length={certBase64.Trim().Length})" : "No")}");
            diagnostics.AppendLine($"- Password Configured: {(!string.IsNullOrWhiteSpace(certPassword) ? "Yes" : "No")}");
            if (!string.IsNullOrWhiteSpace(base64FailureReason))
            {
                diagnostics.AppendLine($"- Base64 Failure Reason: {base64FailureReason}");
            }
            diagnostics.AppendLine("- Candidate Disk Paths Checked:");
            foreach (var path in candidatePaths.Distinct())
            {
                diagnostics.AppendLine($"    * '{path}' (Exists: {File.Exists(path)})");
            }
            diagnostics.AppendLine("Remediation: Configure 'PRINTING__CERTIFICATEPASSWORD' (or 'Printing__CertificatePassword') and optionally 'PRINTING__CERTIFICATEBASE64PFX' (or 'Printing__CertificateBase64Pfx') environment variables in hosting portal, or deploy 'qz-signing.pfx' to 'App_Data/certs/'.");

            throw new InvalidOperationException(diagnostics.ToString());
        }

        // 3. Fallback for Local Development & Testing ONLY: Generate self-signed RSA-2048 keypair
        var existingFileOnDisk = candidatePaths.Distinct().FirstOrDefault(File.Exists);
        if (existingFileOnDisk != null)
        {
            _logger.LogError(
                "A persistent QZ Tray certificate exists on disk at '{CertPath}', but could not be decrypted with configured credentials. " +
                "Generating an ephemeral in-memory certificate for this session to avoid crash. " +
                "Existing disk certificate will NOT be overwritten to protect workstation trust. " +
                "Remediation: Provide the correct password via PRINTING__CERTIFICATEPASSWORD or Printing:CertificatePassword.",
                existingFileOnDisk);
        }
        else
        {
            _logger.LogWarning("No existing QZ Tray certificate found on disk or configuration. Generating development RSA-2048 signing key pair.");
        }

        _rsa = RSA.Create(2048);
        var subject = new X500DistinguishedName("CN=Younes POS Digital Signing, O=Younes Perfumes & Cosmetics, C=EG");
        var certRequest = new CertificateRequest(subject, _rsa, HashAlgorithmName.SHA512, RSASignaturePadding.Pkcs1);
        certRequest.CertificateExtensions.Add(new X509BasicConstraintsExtension(false, false, 0, false));
        certRequest.CertificateExtensions.Add(new X509KeyUsageExtension(X509KeyUsageFlags.DigitalSignature, true));

        _certificate = certRequest.CreateSelfSigned(
            DateTimeOffset.UtcNow.AddDays(-1),
            DateTimeOffset.UtcNow.AddYears(10));

        _certificatePem = _certificate.ExportCertificatePem();
        ValidateCertificateIntegrity(_certificate, _rsa, _logger, "Development Self-Signed Generator", out _sha256Fingerprint, out _sha1Thumbprint);

        // Only persist to disk if no certificate already exists at target location
        var savePath = Path.Combine(AppContext.BaseDirectory, "certs", "qz-signing.pfx");
        if (!File.Exists(savePath))
        {
            try
            {
                var targetDir = Path.GetDirectoryName(savePath);
                if (!string.IsNullOrEmpty(targetDir) && !Directory.Exists(targetDir))
                {
                    Directory.CreateDirectory(targetDir);
                }

                var pfxBytes = _certificate.Export(X509ContentType.Pfx, certPassword ?? string.Empty);
                File.WriteAllBytes(savePath, pfxBytes);
                _logger.LogInformation("Persisted development QZ Tray signing certificate to {CertPath}", savePath);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Could not persist development QZ Tray certificate to disk. Using in-memory certificate.");
            }
        }
        else
        {
            _logger.LogInformation("Preserving existing certificate file at {CertPath}; development generated certificate held in-memory only.", savePath);
        }
    }

    /// <summary>
    /// Loads a PKCS#12 (PFX) certificate using flags safe for IIS application pools.
    /// Prioritizes in-memory EphemeralKeySet to avoid disk keystore access, with standard fallbacks.
    /// </summary>
    private static X509Certificate2 LoadPkcs12Robust(byte[] rawBytes, string? password)
    {
        // 1. Try EphemeralKeySet: completely in-memory, never writes to disk/user profile, optimal for IIS & cloud
        try
        {
            return X509CertificateLoader.LoadPkcs12(rawBytes, password, X509KeyStorageFlags.EphemeralKeySet);
        }
        catch (CryptographicException)
        {
            // 2. Fallback to MachineKeySet | Exportable if host environment requires CNG machine key provider
            try
            {
                return X509CertificateLoader.LoadPkcs12(rawBytes, password, X509KeyStorageFlags.MachineKeySet | X509KeyStorageFlags.Exportable);
            }
            catch (CryptographicException)
            {
                // 3. Fallback to DefaultKeySet
                return X509CertificateLoader.LoadPkcs12(rawBytes, password, X509KeyStorageFlags.DefaultKeySet);
            }
        }
    }

    /// <summary>
    /// Validates cryptographic consistency: private key existence, validity window, and signature self-test.
    /// </summary>
    private static void ValidateCertificateIntegrity(
        X509Certificate2 cert,
        RSA rsa,
        ILogger logger,
        string sourceDescription,
        out string sha256Fingerprint,
        out string sha1Thumbprint)
    {
        if (!cert.HasPrivateKey)
        {
            throw new InvalidOperationException($"The certificate loaded from '{sourceDescription}' does not contain a private key.");
        }

        var now = DateTimeOffset.UtcNow;
        if (now < cert.NotBefore || now > cert.NotAfter)
        {
            logger.LogWarning(
                "QZ Tray certificate from '{Source}' is outside its validity window! ValidFrom='{ValidFrom}', ValidUntil='{ValidUntil}', CurrentUtc='{CurrentUtc}'",
                sourceDescription, cert.NotBefore, cert.NotAfter, now);
        }

        // Cryptographic self-test: sign test data and verify against the public key
        byte[] testData = Encoding.UTF8.GetBytes("YounesPOS_QzTray_Integrity_SelfTest_" + now.ToUnixTimeSeconds());
        byte[] testSignature = rsa.SignData(testData, HashAlgorithmName.SHA512, RSASignaturePadding.Pkcs1);

        using var rsaPublic = cert.GetRSAPublicKey()
            ?? throw new InvalidOperationException($"The public RSA key could not be extracted from certificate loaded from '{sourceDescription}'.");

        bool selfTestPassed = rsaPublic.VerifyData(testData, testSignature, HashAlgorithmName.SHA512, RSASignaturePadding.Pkcs1);
        if (!selfTestPassed)
        {
            throw new CryptographicException($"Self-test failed: RSA private key does not match public key in certificate loaded from '{sourceDescription}'.");
        }

        sha256Fingerprint = Convert.ToHexString(cert.GetCertHash(HashAlgorithmName.SHA256));
        sha1Thumbprint = cert.Thumbprint;

        logger.LogInformation(
            "Successfully validated QZ Tray signing certificate from '{Source}'. Subject='{Subject}', SHA256='{Sha256}', SHA1='{Sha1}', ValidUntil='{ValidUntil}'",
            sourceDescription, cert.Subject, sha256Fingerprint, sha1Thumbprint, cert.NotAfter);
    }

    /// <inheritdoc />
    public string GetPublicCertificatePem()
    {
        ObjectDisposedException.ThrowIf(_disposed, this);
        return _certificatePem;
    }

    /// <inheritdoc />
    public string SignData(string toSign)
    {
        ObjectDisposedException.ThrowIf(_disposed, this);

        if (string.IsNullOrEmpty(toSign))
        {
            throw new ArgumentException("Payload to sign cannot be null or empty.", nameof(toSign));
        }

        byte[] dataBytes = Encoding.UTF8.GetBytes(toSign);
        byte[] signatureBytes = _rsa.SignData(dataBytes, HashAlgorithmName.SHA512, RSASignaturePadding.Pkcs1);

        return Convert.ToBase64String(signatureBytes);
    }

    /// <summary>
    /// Gets the SHA-256 fingerprint (hex) of the active public certificate.
    /// </summary>
    public string Sha256Fingerprint
    {
        get
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            return _sha256Fingerprint;
        }
    }

    /// <summary>
    /// Gets the SHA-1 thumbprint (hex) of the active public certificate.
    /// </summary>
    public string Sha1Thumbprint
    {
        get
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            return _sha1Thumbprint;
        }
    }

    public void Dispose()
    {
        if (!_disposed)
        {
            _rsa.Dispose();
            _certificate.Dispose();
            _disposed = true;
            GC.SuppressFinalize(this);
        }
    }
}
