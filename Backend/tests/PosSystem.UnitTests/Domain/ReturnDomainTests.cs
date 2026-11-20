using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using Xunit;

namespace PosSystem.UnitTests.Domain;

public class ReturnDomainTests
{
    [Fact]
    public void Constructor_WithValidParameters_CreatesReturnInstance()
    {
        var now = DateTime.UtcNow;
        var returnEntity = new Return("RET-20261106-0001", 10, 1, now, PaymentMethod.Cash, "Damaged atomizer");

        Assert.Equal("RET-20261106-0001", returnEntity.ReturnNumber);
        Assert.Equal(10, returnEntity.SalesInvoiceId);
        Assert.Equal(1, returnEntity.ProcessedByUserId);
        Assert.Equal(PaymentMethod.Cash, returnEntity.RefundPaymentMethod);
        Assert.Equal("Damaged atomizer", returnEntity.Reason);
        Assert.Equal(0m, returnEntity.TotalRefundAmount);
        Assert.Empty(returnEntity.Items);
    }

    [Fact]
    public void Constructor_WithInvalidRefundMethod_ThrowsException()
    {
        var now = DateTime.UtcNow;
        Assert.Throws<BusinessRuleValidationException>(() =>
            new Return("RET-20261106-0001", 10, 1, now, "InvalidMethod"));
    }

    [Fact]
    public void AddItem_CalculatesLineTotalAndRecalculatesAggregateTotal()
    {
        var now = DateTime.UtcNow;
        var returnEntity = new Return("RET-20261106-0001", 10, 1, now, PaymentMethod.Cash);

        returnEntity.AddItem(1, 101, "Sauvage Dior 100ml", 2, 450m);
        returnEntity.AddItem(2, 102, "Bleu de Chanel 50ml", 1, 600m);

        Assert.Equal(2, returnEntity.Items.Count);
        Assert.Equal(1500m, returnEntity.TotalRefundAmount);

        var firstItem = returnEntity.Items.First();
        Assert.Equal(900m, firstItem.LineTotalRefund);
    }

    [Fact]
    public void ReturnItem_ZeroOrNegativeQuantity_ThrowsException()
    {
        Assert.Throws<BusinessRuleValidationException>(() =>
            new ReturnItem(1, 101, "Test Perfume", 0, 100m));

        Assert.Throws<BusinessRuleValidationException>(() =>
            new ReturnItem(1, 101, "Test Perfume", -1, 100m));
    }

    [Fact]
    public void SalesInvoice_ApplyReturnRefund_ReducesRemainingAmountAndUpdatesStatus()
    {
        var invoice = new SalesInvoice("INV-20261106-0001", 1, DateTime.UtcNow);
        invoice.AddItem(1, "Perfume A", 2, 500m); // Total: 1000m
        invoice.Complete(DateTime.UtcNow);
        invoice.AddPayment(400m, PaymentMethod.Cash, 1, DateTime.UtcNow); // Paid: 400, Remaining: 600, PartiallyPaid

        Assert.Equal(600m, invoice.RemainingAmount);
        Assert.Equal(SalesInvoicePaymentStatus.PartiallyPaid, invoice.PaymentStatus);

        // Refund 600m balance reduction
        invoice.ApplyReturnRefund(600m);

        Assert.Equal(0m, invoice.RemainingAmount);
        Assert.Equal(SalesInvoicePaymentStatus.Paid, invoice.PaymentStatus);
    }
}
