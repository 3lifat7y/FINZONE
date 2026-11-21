using FluentAssertions;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using Xunit;

namespace PosSystem.UnitTests.Domain;

public class SubscriptionAndPaymentDomainTests
{
    [Fact]
    public void SubscriptionPlan_CreatedByDefault_MustBeInactiveDraft()
    {
        var plan = new SubscriptionPlan(
            name: "Professional Plan",
            code: "Professional",
            description: "Pro retail plan",
            monthlyPrice: 49.00m,
            annualPrice: 490.00m,
            maxProducts: 2500,
            maxUsers: 5,
            maxMonthlyAiScans: 50);

        plan.IsActive.Should().BeFalse("Mandatory Business Rule: Plans remain inactive until explicit approval.");
        plan.Name.Should().Be("Professional Plan");
        plan.Code.Should().Be("Professional");
        plan.MonthlyPrice.Should().Be(49.00m);
        plan.AnnualPrice.Should().Be(490.00m);
        plan.MaxProducts.Should().Be(2500);
        plan.MaxUsers.Should().Be(5);
        plan.MaxMonthlyAiScans.Should().Be(50);
    }

    [Fact]
    public void SubscriptionPlan_ActivateAndDeactivate_UpdatesStatus()
    {
        var plan = new SubscriptionPlan("Starter", "Starter", null, 19m, 190m, 500, 2);
        plan.IsActive.Should().BeFalse();

        plan.Activate();
        plan.IsActive.Should().BeTrue();

        plan.Deactivate();
        plan.IsActive.Should().BeFalse();
    }

    [Fact]
    public void SubscriptionPlan_NegativePrices_ShouldThrowValidationException()
    {
        var act = () => new SubscriptionPlan("Test", "Test", null, -10m, 100m, 500, 2);
        act.Should().Throw<BusinessRuleValidationException>();
    }

    [Fact]
    public void SubscriptionPlan_AddAndRemoveFeature_ModifiesCollection()
    {
        var plan = new SubscriptionPlan("Pro", "Pro", null, 49m, 490m, 2500, 5);
        plan.AddFeature("pos.sales_checkout");
        plan.AddFeature("ai.invoice_ocr");

        plan.Features.Should().HaveCount(2);
        plan.Features.Select(f => f.FeatureCode).Should().Contain("pos.sales_checkout");

        plan.RemoveFeature("ai.invoice_ocr");
        plan.Features.Should().HaveCount(1);
        plan.Features.Select(f => f.FeatureCode).Should().NotContain("ai.invoice_ocr");
    }

    [Fact]
    public void TenantSubscription_OperationalStatus_EvaluatesCorrectly()
    {
        var tenantId = Guid.NewGuid();
        var planId = Guid.NewGuid();

        // 1. Active subscription
        var activeSub = new TenantSubscription(tenantId, planId, SubscriptionStatus.Active);
        activeSub.IsOperational().Should().BeTrue();

        // 2. Trial within window
        var trialSub = new TenantSubscription(tenantId, planId, SubscriptionStatus.Trial, trialEndsUtc: DateTime.UtcNow.AddDays(5));
        trialSub.IsOperational().Should().BeTrue();

        // 3. Trial expired
        var expiredTrial = new TenantSubscription(tenantId, planId, SubscriptionStatus.Trial, trialEndsUtc: DateTime.UtcNow.AddDays(-1));
        expiredTrial.IsOperational().Should().BeFalse();

        // 4. PastDue within 5-day grace period
        var pastDueSub = new TenantSubscription(tenantId, planId, SubscriptionStatus.PastDue, gracePeriodEndsUtc: DateTime.UtcNow.AddDays(3));
        pastDueSub.IsOperational().Should().BeTrue();

        // 5. PastDue after grace period elapsed
        var expiredPastDue = new TenantSubscription(tenantId, planId, SubscriptionStatus.PastDue, gracePeriodEndsUtc: DateTime.UtcNow.AddDays(-1));
        expiredPastDue.IsOperational().Should().BeFalse();

        // 6. Suspended
        var suspendedSub = new TenantSubscription(tenantId, planId, SubscriptionStatus.Suspended);
        suspendedSub.IsOperational().Should().BeFalse();

        // 7. Cancelled but still before EndDate
        var cancelledSub = new TenantSubscription(tenantId, planId, SubscriptionStatus.Cancelled, endDateUtc: DateTime.UtcNow.AddDays(10));
        cancelledSub.IsOperational().Should().BeTrue();

        // 8. Cancelled after EndDate
        var expiredCancelled = new TenantSubscription(tenantId, planId, SubscriptionStatus.Cancelled, endDateUtc: DateTime.UtcNow.AddDays(-2));
        expiredCancelled.IsOperational().Should().BeFalse();
    }

    [Fact]
    public void TenantSubscription_ActivateAndRenew_UpdatesDatesAndStatus()
    {
        var tenantId = Guid.NewGuid();
        var planId = Guid.NewGuid();
        var sub = new TenantSubscription(tenantId, planId, SubscriptionStatus.Draft);

        var start = DateTime.UtcNow;
        var end = start.AddMonths(1);
        sub.Activate(start, end);

        sub.Status.Should().Be(SubscriptionStatus.Active);
        sub.StartDateUtc.Should().Be(start);
        sub.EndDateUtc.Should().Be(end);

        var renewalEnd = end.AddMonths(1);
        sub.Renew(renewalEnd);
        sub.EndDateUtc.Should().Be(renewalEnd);
    }

    [Fact]
    public void TenantUsageRecord_IncrementDecrementReset_MaintainsInvariants()
    {
        var tenantId = Guid.NewGuid();
        var record = new TenantUsageRecord(tenantId, QuotaMetricCodes.ActiveProducts, initialUsage: 10);

        record.CurrentUsage.Should().Be(10);

        record.Increment(5);
        record.CurrentUsage.Should().Be(15);

        record.Decrement(8);
        record.CurrentUsage.Should().Be(7);

        // Decrement below 0 is clamped to 0
        record.Decrement(50);
        record.CurrentUsage.Should().Be(0);

        record.Reset(25);
        record.CurrentUsage.Should().Be(25);
    }

    [Fact]
    public void BillingInvoice_CalculationAndStatusTransitions_AreConsistent()
    {
        var tenantId = Guid.NewGuid();
        var subId = Guid.NewGuid();

        var invoice = new BillingInvoice(
            tenantId,
            subId,
            "INV-SUB-2026-0001",
            amount: 100m,
            taxAmount: 14m,
            currency: "EGP");

        invoice.TotalAmount.Should().Be(114m);
        invoice.Status.Should().Be(BillingInvoiceStatus.Draft);

        invoice.MarkPendingReview();
        invoice.Status.Should().Be(BillingInvoiceStatus.PendingReview);

        invoice.MarkPaid(DateTime.UtcNow, "VodafoneCash");
        invoice.Status.Should().Be(BillingInvoiceStatus.Paid);
        invoice.PaymentMethod.Should().Be("VodafoneCash");
        invoice.PaidAtUtc.Should().NotBeNull();
    }

    [Fact]
    public void PaymentTransaction_SubmitProofAndApprove_FollowsLifecycle()
    {
        var tenantId = Guid.NewGuid();
        var invoiceId = Guid.NewGuid();

        var txn = new PaymentTransaction(
            tenantId,
            invoiceId,
            "TXN-SUB-20261121-00001",
            ManualPaymentMethodCodes.VodafoneCash,
            PaymentProviderType.Manual,
            amount: 490m);

        txn.Status.Should().Be(PaymentTransactionStatus.PendingSubmission);

        txn.SubmitProof("01012345678", "VF-123456", "https://storage.finzone.io/proof.jpg", "notes");
        txn.Status.Should().Be(PaymentTransactionStatus.PendingReview);
        txn.SenderIdentifier.Should().Be("01012345678");
        txn.ExternalReference.Should().Be("VF-123456");

        txn.Approve(1, "Receipt verified");
        txn.Status.Should().Be(PaymentTransactionStatus.Approved);
        txn.ReviewedByUserId.Should().Be(1);
        txn.ReviewNotes.Should().Be("Receipt verified");
    }

    [Fact]
    public void PaymentTransaction_Reject_RequiresRejectionReason()
    {
        var tenantId = Guid.NewGuid();
        var invoiceId = Guid.NewGuid();

        var txn = new PaymentTransaction(
            tenantId,
            invoiceId,
            "TXN-SUB-20261121-00002",
            ManualPaymentMethodCodes.InstaPay,
            PaymentProviderType.Manual,
            amount: 490m);

        txn.SubmitProof("user@instapay", "REF-999", "https://storage.finzone.io/proof.jpg");

        var act = () => txn.Reject(1, "");
        act.Should().Throw<BusinessRuleValidationException>();

        txn.Reject(1, "Reference mismatch in bank app");
        txn.Status.Should().Be(PaymentTransactionStatus.Rejected);
        txn.ReviewNotes.Should().Be("Reference mismatch in bank app");
    }
}
