namespace PosSystem.Application.Common.Interfaces;

/// <summary>
/// Service abstraction for secure password hashing and verification.
/// </summary>
public interface IPasswordHasher
{
    string HashPassword(string password);
    bool VerifyPassword(string hashedPassword, string providedPassword);
}
