using PosSystem.Domain.Common;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Registered client entity in FINZONE POS with tracked balance.
/// Outstanding balance automatically reflects unpaid amounts from completed sales invoices, subsequent payments,
/// returns, cancellations, and separately recorded manual adjustments (superseding DEC-08).
/// </summary>
public class Customer : AuditableEntity<int>, IAggregateRoot, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string Name { get; private set; } = string.Empty;
    public string PhoneNumber { get; private set; } = string.Empty;
    public decimal OutstandingBalance { get; private set; } = 0m;
    public string? Allergies { get; private set; }
    public string? ChronicConditions { get; private set; }
    public string? InsuranceProvider { get; private set; }
    public decimal? DiscountRate { get; private set; }

    // Navigation properties
    public virtual ICollection<CustomerBalanceAdjustment> BalanceAdjustments { get; private set; } = new List<CustomerBalanceAdjustment>();
    public virtual ICollection<SalesInvoice> SalesInvoices { get; private set; } = new List<SalesInvoice>();

    // EF Core parameterless constructor
    protected Customer() { }

    public Customer(
        string name,
        string phoneNumber,
        decimal initialBalance = 0m,
        string? allergies = null,
        string? chronicConditions = null,
        string? insuranceProvider = null,
        decimal? discountRate = null)
    {
        SetName(name);
        SetPhoneNumber(phoneNumber);
        OutstandingBalance = initialBalance;
        UpdateMedicalProfile(allergies, chronicConditions, insuranceProvider, discountRate);
    }

    public void UpdateDetails(
        string name,
        string phoneNumber,
        string? allergies = null,
        string? chronicConditions = null,
        string? insuranceProvider = null,
        decimal? discountRate = null)
    {
        SetName(name);
        SetPhoneNumber(phoneNumber);
        UpdateMedicalProfile(allergies, chronicConditions, insuranceProvider, discountRate);
    }

    public void UpdateMedicalProfile(
        string? allergies,
        string? chronicConditions,
        string? insuranceProvider,
        decimal? discountRate)
    {
        if (discountRate.HasValue && (discountRate.Value < 0m || discountRate.Value > 100m))
        {
            throw new BusinessRuleValidationException("INVALID_DISCOUNT_RATE", "نسبة الخصم يجب أن تكون بين 0 و 100.");
        }

        Allergies = string.IsNullOrWhiteSpace(allergies) ? null : allergies.Trim();
        ChronicConditions = string.IsNullOrWhiteSpace(chronicConditions) ? null : chronicConditions.Trim();
        InsuranceProvider = string.IsNullOrWhiteSpace(insuranceProvider) ? null : insuranceProvider.Trim();
        DiscountRate = discountRate;
    }

    public void AdjustBalance(decimal adjustmentAmount)
    {
        OutstandingBalance += adjustmentAmount;
    }

    private void SetName(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
        {
            throw new BusinessRuleValidationException("CUSTOMER_NAME_REQUIRED", "Customer name is required.");
        }

        var trimmed = name.Trim();
        if (trimmed.Length < 2 || trimmed.Length > 150)
        {
            throw new BusinessRuleValidationException("INVALID_CUSTOMER_NAME_LENGTH", "Customer name must be between 2 and 150 characters.");
        }

        Name = trimmed;
    }

    private void SetPhoneNumber(string phoneNumber)
    {
        if (string.IsNullOrWhiteSpace(phoneNumber))
        {
            throw new BusinessRuleValidationException("PHONE_NUMBER_REQUIRED", "Phone number is required.");
        }

        var trimmed = phoneNumber.Trim();
        if (trimmed.Length < 3 || trimmed.Length > 20)
        {
            throw new BusinessRuleValidationException("INVALID_PHONE_NUMBER_LENGTH", "Phone number must be between 3 and 20 characters.");
        }

        PhoneNumber = trimmed;
    }
}
