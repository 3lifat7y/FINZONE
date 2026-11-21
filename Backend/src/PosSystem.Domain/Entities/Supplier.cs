using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Central vendor registry representing parties from whom goods are purchased for Younes Perfumes & Cosmetics.
/// </summary>
public class Supplier : AuditableEntity<int>, IAggregateRoot, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string Name { get; private set; } = string.Empty;
    public string? ContactPerson { get; private set; }
    public string? PhoneNumber { get; private set; }
    public string? Address { get; private set; }

    // EF Core parameterless constructor
    protected Supplier() { }

    public Supplier(string name, string? contactPerson = null, string? phoneNumber = null, string? address = null)
    {
        SetName(name);
        SetDetails(contactPerson, phoneNumber, address);
    }

    public void UpdateDetails(string name, string? contactPerson, string? phoneNumber, string? address)
    {
        SetName(name);
        SetDetails(contactPerson, phoneNumber, address);
    }

    private void SetName(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new BusinessRuleValidationException("SUPPLIER_NAME_REQUIRED", "Supplier name is required.");
        }

        var trimmed = name.Trim();
        if (trimmed.Length < 2 || trimmed.Length > 150)
        {
            throw new BusinessRuleValidationException("INVALID_SUPPLIER_NAME_LENGTH", "Supplier name must be between 2 and 150 characters.");
        }

        Name = trimmed;
    }

    private void SetDetails(string? contactPerson, string? phoneNumber, string? address)
    {
        ContactPerson = string.IsNullOrWhiteSpace(contactPerson) ? null : contactPerson.Trim();
        PhoneNumber = string.IsNullOrWhiteSpace(phoneNumber) ? null : phoneNumber.Trim();
        Address = string.IsNullOrWhiteSpace(address) ? null : address.Trim();

        if (ContactPerson?.Length > 100)
        {
            throw new BusinessRuleValidationException("INVALID_CONTACT_PERSON_LENGTH", "Contact person cannot exceed 100 characters.");
        }

        if (PhoneNumber?.Length > 20)
        {
            throw new BusinessRuleValidationException("INVALID_PHONE_NUMBER_LENGTH", "Phone number cannot exceed 20 characters.");
        }

        if (Address?.Length > 250)
        {
            throw new BusinessRuleValidationException("INVALID_ADDRESS_LENGTH", "Address cannot exceed 250 characters.");
        }
    }
}
