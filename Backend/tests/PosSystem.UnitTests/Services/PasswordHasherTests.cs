using FluentAssertions;
using PosSystem.Infrastructure.Services;

namespace PosSystem.UnitTests.Services;

public class PasswordHasherTests
{
    private readonly PasswordHasher _hasher = new();

    [Fact]
    public void HashPassword_ShouldGenerate_ValidPbkdf2Hash()
    {
        var password = "SecurePassword123!";
        var hash = _hasher.HashPassword(password);

        hash.Should().NotBeNullOrWhiteSpace();
        hash.Split(';').Should().HaveCount(3);
    }

    [Fact]
    public void VerifyPassword_WithCorrectPassword_ShouldReturnTrue()
    {
        var password = "CorrectPassword@2026";
        var hash = _hasher.HashPassword(password);

        var isValid = _hasher.VerifyPassword(hash, password);

        isValid.Should().BeTrue();
    }

    [Fact]
    public void VerifyPassword_WithIncorrectPassword_ShouldReturnFalse()
    {
        var password = "CorrectPassword@2026";
        var hash = _hasher.HashPassword(password);

        var isValid = _hasher.VerifyPassword(hash, "WrongPassword@2026");

        isValid.Should().BeFalse();
    }

    [Fact]
    public void HashPassword_ShouldProduceDifferentHashes_ForSamePassword_DueToSalt()
    {
        var password = "IdenticalPassword@1";
        var hash1 = _hasher.HashPassword(password);
        var hash2 = _hasher.HashPassword(password);

        hash1.Should().NotBe(hash2);
        _hasher.VerifyPassword(hash1, password).Should().BeTrue();
        _hasher.VerifyPassword(hash2, password).Should().BeTrue();
    }
}
