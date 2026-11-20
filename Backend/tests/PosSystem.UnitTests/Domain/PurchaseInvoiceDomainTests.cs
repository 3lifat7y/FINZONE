using FluentAssertions;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using Xunit;

namespace PosSystem.UnitTests.Domain;

public class PurchaseInvoiceDomainTests
{
    [Fact]
    public void CreateInvoice_ShouldInitializeInDraftStatus_WithZeroTotal()
    {
        var invoice = new PurchaseInvoice("INV-TEST-01", supplierId: 1, invoiceDate: DateTime.UtcNow);

        invoice.InvoiceNumber.Should().Be("INV-TEST-01");
        invoice.SupplierId.Should().Be(1);
        invoice.Status.Should().Be(PurchaseInvoiceStatus.Draft);
        invoice.TotalAmount.Should().Be(0m);
        invoice.Items.Should().BeEmpty();
    }

    [Fact]
    public void AddItem_ShouldCalculateLineTotalAndInvoiceTotal()
    {
        var invoice = new PurchaseInvoice("INV-TEST-01", 1, DateTime.UtcNow);

        invoice.AddItem(productId: 10, "Perfume A", quantity: 5, actualPurchasePricePerUnit: 100m);
        invoice.AddItem(productId: 20, "Perfume B", quantity: 2, actualPurchasePricePerUnit: 250m);

        invoice.TotalAmount.Should().Be(1000m); // 5*100 + 2*250 = 500 + 500
        invoice.Items.Count.Should().Be(2);
    }

    [Fact]
    public void ConfirmReceiving_WhenInDraft_ShouldTransitionToReceived()
    {
        var invoice = new PurchaseInvoice("INV-TEST-01", 1, DateTime.UtcNow);
        invoice.AddItem(1, "Perfume", 5, 100m);

        var now = DateTime.UtcNow;
        invoice.ConfirmReceiving(now);

        invoice.Status.Should().Be(PurchaseInvoiceStatus.Received);
        invoice.ReceivedAtUtc.Should().Be(now);
    }

    [Fact]
    public void ConfirmReceiving_WhenAlreadyReceived_ShouldThrowBusinessRuleValidationException()
    {
        var invoice = new PurchaseInvoice("INV-TEST-01", 1, DateTime.UtcNow);
        invoice.AddItem(1, "Perfume", 5, 100m);
        invoice.ConfirmReceiving(DateTime.UtcNow);

        var act = () => invoice.ConfirmReceiving(DateTime.UtcNow);
        act.Should().Throw<BusinessRuleValidationException>();
    }

    [Fact]
    public void Cancel_WhenReceived_ShouldTransitionToCancelled_WithAuditDetails()
    {
        var invoice = new PurchaseInvoice("INV-TEST-01", 1, DateTime.UtcNow);
        invoice.AddItem(1, "Perfume", 5, 100m);
        invoice.ConfirmReceiving(DateTime.UtcNow);

        var cancelTime = DateTime.UtcNow;
        invoice.Cancel(cancelledByUserId: 1, reason: "Defective batch", cancelTime);

        invoice.Status.Should().Be(PurchaseInvoiceStatus.Cancelled);
        invoice.CancelledByUserId.Should().Be(1);
        invoice.CancellationReason.Should().Be("Defective batch");
        invoice.CancelledAtUtc.Should().Be(cancelTime);
    }

    [Fact]
    public void Cancel_WhenInDraft_ShouldThrowBusinessRuleValidationException()
    {
        var invoice = new PurchaseInvoice("INV-TEST-01", 1, DateTime.UtcNow);
        invoice.AddItem(1, "Perfume", 5, 100m);

        var act = () => invoice.Cancel(1, "Reason", DateTime.UtcNow);
        act.Should().Throw<BusinessRuleValidationException>();
    }

    [Fact]
    public void UpdateDraft_WhenInDraft_ShouldUpdateInvoiceNumberSupplierAndDate()
    {
        var invoice = new PurchaseInvoice("DRAFT-OLD-01", 1, DateTime.UtcNow);
        var newDate = DateTime.UtcNow.AddDays(-1);

        invoice.UpdateDraft("INV-NEW-99", 2, newDate);

        invoice.InvoiceNumber.Should().Be("INV-NEW-99");
        invoice.SupplierId.Should().Be(2);
        invoice.InvoiceDate.Should().Be(newDate);
        invoice.Status.Should().Be(PurchaseInvoiceStatus.Draft);
    }

    [Fact]
    public void UpdateDraft_WhenReceived_ShouldThrowBusinessRuleValidationException()
    {
        var invoice = new PurchaseInvoice("INV-TEST-01", 1, DateTime.UtcNow);
        invoice.AddItem(1, "Perfume", 5, 100m);
        invoice.ConfirmReceiving(DateTime.UtcNow);

        var act = () => invoice.UpdateDraft("INV-CHANGED", 2, DateTime.UtcNow);
        act.Should().Throw<BusinessRuleValidationException>()
            .WithMessage("*Only Draft invoices allow invoice number changes*");
    }

    [Fact]
    public void UpdateDraft_WithEmptyInvoiceNumber_ShouldThrowBusinessRuleValidationException()
    {
        var invoice = new PurchaseInvoice("INV-TEST-01", 1, DateTime.UtcNow);

        var act = () => invoice.UpdateDraft("   ", 1, DateTime.UtcNow);
        act.Should().Throw<BusinessRuleValidationException>()
            .WithMessage("*Purchase invoice number is required*");
    }
}
