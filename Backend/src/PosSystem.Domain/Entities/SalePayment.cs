using PosSystem.Domain.Common;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Immutable financial tender payment recorded against a sales invoice.
/// Supports Cash and ElectronicWallet tender types.
/// </summary>
public class SalePayment : BaseEntity<int>, ITenantEntity
{
    public Guid TenantId { get; set; }
    public int SalesInvoiceId { get; private set; }
    public decimal Amount { get; private set; }
    public string PaymentMethod { get; private set; } = Constants.PaymentMethod.Cash;
    public DateTime PaymentDateTimeUtc { get; private set; }
    public int CollectedByUserId { get; private set; }

    // Navigation properties
    public virtual SalesInvoice? SalesInvoice { get; private set; }
    public virtual AppUser? CollectedByUser { get; private set; }

    // EF Core parameterless constructor
    protected SalePayment() { }

    public SalePayment(
        int salesInvoiceId,
        decimal amount,
        string paymentMethod,
        int collectedByUserId,
        DateTime paymentDateTimeUtc)
    {
        if (amount <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_PAYMENT_AMOUNT", "Payment amount must be greater than zero.");
        }

        if (string.IsNullOrWhiteSpace(paymentMethod) || !Constants.PaymentMethod.All.Contains(paymentMethod))
        {
            throw new BusinessRuleValidationException("UNSUPPORTED_PAYMENT_METHOD", $"Payment method '{paymentMethod}' is not supported. Supported methods: Cash, ElectronicWallet.");
        }

        if (collectedByUserId <= 0)
        {
            throw new BusinessRuleValidationException("INVALID_USER_ID", "Valid collector user ID is required.");
        }

        SalesInvoiceId = salesInvoiceId;
        Amount = amount;
        PaymentMethod = paymentMethod;
        CollectedByUserId = collectedByUserId;
        PaymentDateTimeUtc = paymentDateTimeUtc;
    }
}
