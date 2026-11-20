using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using PosSystem.Infrastructure.Services;
using Xunit;

namespace PosSystem.UnitTests.Services;

public class QzTraySigningServiceTests
{
    private readonly IConfiguration _emptyConfig;

    public QzTraySigningServiceTests()
    {
        _emptyConfig = new ConfigurationBuilder().Build();
    }

    [Fact]
    public void GetPublicCertificatePem_ShouldReturnValidX509PemHeaderAndFooter()
    {
        using var service = new QzTraySigningService(_emptyConfig, NullLogger<QzTraySigningService>.Instance);

        var pem = service.GetPublicCertificatePem();

        Assert.NotNull(pem);
        Assert.StartsWith("-----BEGIN CERTIFICATE-----", pem.Trim());
        Assert.EndsWith("-----END CERTIFICATE-----", pem.Trim());

        // Verify it can be parsed as a real X509 Certificate
        using var cert = X509Certificate2.CreateFromPem(pem);
        Assert.NotNull(cert);
        Assert.Contains("Younes POS", cert.Subject);
    }

    [Fact]
    public void SignData_ShouldReturnCryptographicallyValidSignature_VerifiableWithPublicKey()
    {
        using var service = new QzTraySigningService(_emptyConfig, NullLogger<QzTraySigningService>.Instance);
        var toSign = "test_qz_tray_payload_timestamp_" + DateTimeOffset.UtcNow.ToUnixTimeSeconds();

        var signatureBase64 = service.SignData(toSign);

        Assert.NotNull(signatureBase64);
        var signatureBytes = Convert.FromBase64String(signatureBase64);
        Assert.NotEmpty(signatureBytes);

        // Verify mathematically using public key from certificate
        var pem = service.GetPublicCertificatePem();
        using var cert = X509Certificate2.CreateFromPem(pem);
        using var rsaPublic = cert.GetRSAPublicKey();
        Assert.NotNull(rsaPublic);

        var dataBytes = Encoding.UTF8.GetBytes(toSign);
        var isValid = rsaPublic.VerifyData(dataBytes, signatureBytes, HashAlgorithmName.SHA512, RSASignaturePadding.Pkcs1);

        Assert.True(isValid, "The generated RSA-SHA512 signature must verify successfully against the public certificate.");
    }

    [Fact]
    public void SignData_WithTamperedData_ShouldFailVerification()
    {
        using var service = new QzTraySigningService(_emptyConfig, NullLogger<QzTraySigningService>.Instance);
        var toSign = "original_request_data";

        var signatureBase64 = service.SignData(toSign);
        var signatureBytes = Convert.FromBase64String(signatureBase64);

        var pem = service.GetPublicCertificatePem();
        using var cert = X509Certificate2.CreateFromPem(pem);
        using var rsaPublic = cert.GetRSAPublicKey()!;

        // Attempt verification with modified/tampered data
        var tamperedBytes = Encoding.UTF8.GetBytes("tampered_request_data");
        var isValid = rsaPublic.VerifyData(tamperedBytes, signatureBytes, HashAlgorithmName.SHA512, RSASignaturePadding.Pkcs1);

        Assert.False(isValid, "Tampered data must fail signature verification.");
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    public void SignData_WithNullOrEmptyPayload_ShouldThrowArgumentException(string? invalidToSign)
    {
        using var service = new QzTraySigningService(_emptyConfig, NullLogger<QzTraySigningService>.Instance);

        Assert.Throws<ArgumentException>(() => service.SignData(invalidToSign!));
    }

    [Fact]
    public void Startup_CryptographicSelfVerification_ComputesValidFingerprints()
    {
        using var service = new QzTraySigningService(_emptyConfig, NullLogger<QzTraySigningService>.Instance);

        Assert.False(string.IsNullOrWhiteSpace(service.Sha256Fingerprint));
        Assert.Equal(64, service.Sha256Fingerprint.Length); // 32 bytes in hex = 64 hex chars

        Assert.False(string.IsNullOrWhiteSpace(service.Sha1Thumbprint));
        Assert.Equal(40, service.Sha1Thumbprint.Length); // 20 bytes in hex = 40 hex chars
    }

    [Fact]
    public void LoadFromBase64_WithEphemeralKeySet_SignsAndVerifiesCorrectly()
    {
        // 1. Generate a temporary test PKCS#12 in memory
        using var rsa = RSA.Create(2048);
        var certRequest = new CertificateRequest("CN=Test QZ Cert", rsa, HashAlgorithmName.SHA512, RSASignaturePadding.Pkcs1);
        using var testCert = certRequest.CreateSelfSigned(DateTimeOffset.UtcNow.AddDays(-1), DateTimeOffset.UtcNow.AddDays(1));
        var pfxBytes = testCert.Export(X509ContentType.Pfx, "TestPassword123!");
        var base64Pfx = Convert.ToBase64String(pfxBytes);

        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Printing:CertificateBase64Pfx"] = base64Pfx,
                ["Printing:CertificatePassword"] = "TestPassword123!"
            })
            .Build();

        using var service = new QzTraySigningService(config, NullLogger<QzTraySigningService>.Instance);

        var pem = service.GetPublicCertificatePem();
        using var loadedCert = X509Certificate2.CreateFromPem(pem);
        Assert.Equal(testCert.Thumbprint, loadedCert.Thumbprint);

        var toSign = "hello_qz_tray";
        var signature = service.SignData(toSign);
        using var pubKey = loadedCert.GetRSAPublicKey()!;
        var verified = pubKey.VerifyData(Encoding.UTF8.GetBytes(toSign), Convert.FromBase64String(signature), HashAlgorithmName.SHA512, RSASignaturePadding.Pkcs1);
        Assert.True(verified);
    }

    [Fact]
    public void ProductionMode_WithoutAnyCertificate_ThrowsDescriptiveDiagnosticException()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Environment"] = "Production",
                ["Printing:CertificatePath"] = "non-existent-dir/non-existent.pfx"
            })
            .Build();

        var ex = Assert.Throws<InvalidOperationException>(() =>
            new QzTraySigningService(config, NullLogger<QzTraySigningService>.Instance));

        Assert.Contains("CRITICAL: QZ Tray signing certificate could not be loaded", ex.Message);
        Assert.Contains("Dynamic regeneration is disabled in Production", ex.Message);
        Assert.Contains("non-existent-dir", ex.Message);
        Assert.Contains("Printing__CertificateBase64Pfx", ex.Message);
    }

    [Fact]
    public void ProductionMode_WithCorruptBase64_ReportsBase64FailureInDiagnostics()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Environment"] = "Production",
                ["Printing:CertificateBase64Pfx"] = "ThisIsNotValidBase64@@@!!!",
                ["Printing:CertificatePath"] = "non-existent-dir/non-existent.pfx"
            })
            .Build();

        var ex = Assert.Throws<InvalidOperationException>(() =>
            new QzTraySigningService(config, NullLogger<QzTraySigningService>.Instance));

        Assert.Contains("Base64 Failure Reason", ex.Message);
        Assert.Contains("FormatException", ex.Message);
    }

    [Fact]
    public void TrustedCertificate_WhenLoaded_MatchesWorkstationFingerprints()
    {
        string? certPath = null;
        if (File.Exists(@"C:\ProgramData\YounesPos\certs\qz-signing.pfx"))
        {
            certPath = @"C:\ProgramData\YounesPos\certs\qz-signing.pfx";
        }
        else if (File.Exists(@"Backend/src/PosSystem.Api/certs/qz-signing.pfx"))
        {
            certPath = @"Backend/src/PosSystem.Api/certs/qz-signing.pfx";
        }

        if (certPath == null)
        {
            return; // Skip if test environment does not contain the production certificate
        }

        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Printing:CertificatePath"] = certPath,
                ["Printing:CertificatePassword"] = "YounesPosQzSecret2026!"
            })
            .Build();

        using var service = new QzTraySigningService(config, NullLogger<QzTraySigningService>.Instance);

        Assert.Equal("883683036174D61BFFFC1609FB32AD0DB779320A", service.Sha1Thumbprint, ignoreCase: true);
        Assert.Equal("ADCC3AC2212C8B5E591362937CC2CA1F75222820540A7F47AD6678B2FFD0847C", service.Sha256Fingerprint, ignoreCase: true);

        // Sign data and verify
        var payload = "Younes_POS_Receipt_Print_Verification";
        var signature = service.SignData(payload);
        using var cert = X509Certificate2.CreateFromPem(service.GetPublicCertificatePem());
        using var pubKey = cert.GetRSAPublicKey()!;
        var isValid = pubKey.VerifyData(Encoding.UTF8.GetBytes(payload), Convert.FromBase64String(signature), HashAlgorithmName.SHA512, RSASignaturePadding.Pkcs1);
        Assert.True(isValid);
    }

    [Fact]
    public void ProductionMode_WithoutPasswordConfigured_ReportsPasswordConfiguredNoInDiagnostics()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Environment"] = "Production",
                ["Printing:CertificatePath"] = "non-existent-dir/non-existent.pfx"
            })
            .Build();

        var ex = Assert.Throws<InvalidOperationException>(() =>
            new QzTraySigningService(config, NullLogger<QzTraySigningService>.Instance));

        Assert.Contains("- Password Configured: No", ex.Message);
        Assert.DoesNotContain("YounesPosQzSecret2026!", ex.Message);
    }

    [Fact]
    public void CanonicalCertificate_InDevelopmentWithoutExplicitPassword_LoadsCanonicalThumbprint()
    {
        using var service = new QzTraySigningService(_emptyConfig, NullLogger<QzTraySigningService>.Instance);

        Assert.Equal("883683036174D61BFFFC1609FB32AD0DB779320A", service.Sha1Thumbprint, ignoreCase: true);
        Assert.Equal("ADCC3AC2212C8B5E591362937CC2CA1F75222820540A7F47AD6678B2FFD0847C", service.Sha256Fingerprint, ignoreCase: true);
    }

    [Fact]
    public void DevelopmentMode_NeverOverwritesExistingFileOnDisk()
    {
        var tempDir = Path.Combine(Path.GetTempPath(), "qz_test_" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(tempDir);
        try
        {
            var fakeCertFile = Path.Combine(tempDir, "qz-signing.pfx");
            var originalBytes = new byte[] { 1, 2, 3, 4, 5 };
            File.WriteAllBytes(fakeCertFile, originalBytes);

            var config = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["Environment"] = "Development",
                    ["Printing:CertificatePath"] = fakeCertFile,
                    ["Printing:CertificatePassword"] = "WrongPassword!"
                })
                .Build();

            using var service = new QzTraySigningService(config, NullLogger<QzTraySigningService>.Instance);

            // Verify the original file on disk was NOT overwritten by the ephemeral certificate
            var currentBytes = File.ReadAllBytes(fakeCertFile);
            Assert.Equal(originalBytes, currentBytes);
        }
        finally
        {
            if (Directory.Exists(tempDir))
            {
                Directory.Delete(tempDir, true);
            }
        }
    }
}
