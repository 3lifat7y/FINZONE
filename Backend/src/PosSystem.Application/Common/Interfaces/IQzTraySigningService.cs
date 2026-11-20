namespace PosSystem.Application.Common.Interfaces;

/// <summary>
/// Cryptographic service providing X.509 public certificates and RSA message signing
/// for silent QZ Tray peripheral printing without user confirmation dialogs.
/// </summary>
public interface IQzTraySigningService
{
    /// <summary>
    /// Returns the public X.509 signing certificate in PEM format.
    /// </summary>
    string GetPublicCertificatePem();

    /// <summary>
    /// Cryptographically signs the provided QZ Tray request payload using the RSA private key (SHA-512).
    /// </summary>
    /// <param name="toSign">The raw string sent by QZ Tray WebSocket client.</param>
    /// <returns>Base64-encoded cryptographic signature string.</returns>
    string SignData(string toSign);
}
