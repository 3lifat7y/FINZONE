# Finzone — Phase 05 Database Design
## Relational Schema, Multi-Tenancy Partitioning, Manual Payment Structures, and EF Core Mappings

**Document:** `Phase-05-Database-Design.md`  
**Location:** `Implementation-Plans/Phase-05-Database-Design.md`  
**Phase:** Phase 05 — Subscription & Entitlements  
**Status:** ARCHITECTURE PLAN READY — PAYMENT ARCHITECTURE UPDATED — PENDING OWNER APPROVAL  
**Date:** November 21, 2026  
**Architect:** Senior .NET 10 Solution Architect & Database Specialist  
**Target RDBMS:** Microsoft SQL Server 2022 / Azure SQL Database  
**ORM:** Entity Framework Core 10.0 (Code-First with Additive Migration)

---

## 1. Relational Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    SubscriptionPlans ||--o{ PlanFeatures : "defines entitlements"
    SubscriptionPlans ||--o{ TenantSubscriptions : "subscribed to by"
    Tenants ||--o{ TenantSubscriptions : "owns"
    Tenants ||--o{ TenantUsageRecords : "tracks capacity"
    Tenants ||--o{ BillingInvoices : "billed"
    TenantSubscriptions ||--o{ BillingInvoices : "generates charges"
    Tenants ||--o{ PaymentTransactions : "executes payments"
    BillingInvoices ||--o{ PaymentTransactions : "settled by"
    PaymentTransactions ||--o{ PaymentAuditLogs : "tracks audit trail"

    SubscriptionPlans {
        uniqueidentifier Id PK
        nvarchar(100) Name
        nvarchar(50) Code UK
        nvarchar(500) Description
        decimal(18,2) MonthlyPrice
        decimal(18,2) AnnualPrice
        int MaxProducts
        int MaxUsers
        int MaxMonthlyAiScans
        int MaxBranches
        bit IsActive
        int TrialDays
        datetime2 CreatedAtUtc
    }

    PlanFeatures {
        uniqueidentifier Id PK
        uniqueidentifier PlanId FK
        nvarchar(100) FeatureCode
        bit IsIncluded
        datetime2 CreatedAtUtc
    }

    TenantSubscriptions {
        uniqueidentifier Id PK
        uniqueidentifier TenantId FK
        uniqueidentifier PlanId FK
        nvarchar(50) Status
        nvarchar(20) BillingCycle
        datetime2 StartDateUtc
        datetime2 EndDateUtc
        datetime2 TrialEndsUtc
        datetime2 GracePeriodEndsUtc
        bit AutoRenew
        datetime2 CancelledAtUtc
        nvarchar(500) CancellationReason
        datetime2 CreatedAtUtc
        datetime2 UpdatedAtUtc
        rowversion RowVersion
    }

    TenantUsageRecords {
        uniqueidentifier Id PK
        uniqueidentifier TenantId FK
        nvarchar(50) MetricCode
        int CurrentUsage
        datetime2 PeriodStartDateUtc
        datetime2 PeriodEndDateUtc
        datetime2 UpdatedAtUtc
        rowversion RowVersion
    }

    BillingInvoices {
        uniqueidentifier Id PK
        uniqueidentifier TenantId FK
        uniqueidentifier SubscriptionId FK
        nvarchar(50) InvoiceNumber UK
        decimal(18,2) Amount
        decimal(18,2) TaxAmount
        decimal(18,2) TotalAmount
        nvarchar(10) Currency
        nvarchar(50) Status
        datetime2 BillingPeriodStartUtc
        datetime2 BillingPeriodEndUtc
        datetime2 DueDateUtc
        datetime2 PaidAtUtc
        nvarchar(50) PaymentMethod
        datetime2 CreatedAtUtc
    }

    PaymentTransactions {
        uniqueidentifier Id PK
        uniqueidentifier TenantId FK
        uniqueidentifier InvoiceId FK
        nvarchar(100) TransactionReference UK
        nvarchar(50) ProviderCode
        nvarchar(20) ProviderType
        decimal(18,2) Amount
        nvarchar(10) Currency
        nvarchar(50) Status
        nvarchar(150) SenderIdentifier
        nvarchar(150) ExternalReference
        nvarchar(500) ProofAttachmentUrl
        nvarchar(1000) SubmissionNotes
        datetime2 SubmittedAtUtc
        int ReviewedByUserId FK
        datetime2 ReviewedAtUtc
        nvarchar(1000) ReviewNotes
        datetime2 CreatedAtUtc
        datetime2 UpdatedAtUtc
        rowversion RowVersion
    }

    ManualPaymentConfigurations {
        uniqueidentifier Id PK
        nvarchar(50) MethodCode UK
        nvarchar(100) DisplayName
        nvarchar(150) AccountIdentifier
        nvarchar(150) AccountName
        nvarchar(2000) Instructions
        bit IsActive
        datetime2 UpdatedAtUtc
        int UpdatedByUserId FK
    }

    PaymentAuditLogs {
        uniqueidentifier Id PK
        uniqueidentifier TransactionId FK
        nvarchar(50) PreviousStatus
        nvarchar(50) NewStatus
        nvarchar(100) Action
        int TriggeredByUserId
        nvarchar(1000) Details
        datetime2 TimestampUtc
    }
```

---

## 2. Multi-Tenancy Classification & Global Query Filter Policy

| Table Name | Multi-Tenancy Scope | Partition Column | Global Query Filter Applied? | Description |
|:---|:---:|:---:|:---:|:---|
| `SubscriptionPlans` | **Platform (Global)** | None | **No** | Global commercial plan catalog managed by SuperAdmin. |
| `PlanFeatures` | **Platform (Global)** | None | **No** | Feature mappings belonging to global subscription plans. |
| `ManualPaymentConfigurations`| **Platform (Global)** | None | **No** | Admin-configured payment channels (Vodafone Cash, InstaPay, WhatsApp). |
| `TenantSubscriptions` | **Tenant-Scoped** | `TenantId NOT NULL` | **Yes** (`e.TenantId == CurrentTenantId`) | Tenant active contracts and lifecycle states. |
| `TenantUsageRecords` | **Tenant-Scoped** | `TenantId NOT NULL` | **Yes** (`e.TenantId == CurrentTenantId`) | Atomic quota counters per store. |
| `BillingInvoices` | **Tenant-Scoped** | `TenantId NOT NULL` | **Yes** (`e.TenantId == CurrentTenantId`) | Commercial SaaS invoices billed to the store. |
| `PaymentTransactions` | **Tenant-Scoped** | `TenantId NOT NULL` | **Yes** (`e.TenantId == CurrentTenantId`) | Payment attempts, manual proof uploads, and reviews. |
| `PaymentAuditLogs` | **Audit (Scoped/System)**| None (FK to Txn) | **No** (Secured via Transaction) | Immutable audit log of payment status transitions. |
| *(Deferred)* `PaymentWebhookEvents` | **Future Gateway Ingress** | None | **No** | **Deferred from Phase 05 migration.** Introduced only when the first automated gateway is implemented. |

---

## 3. Physical SQL DDL Specification

```sql
-- ============================================================================
-- 1. SubscriptionPlans (Platform Global Catalog)
-- ============================================================================
CREATE TABLE dbo.SubscriptionPlans (
    Id UNIQUEIDENTIFIER NOT NULL CONSTRAINT DF_SubscriptionPlans_Id DEFAULT NEWSEQUENTIALID(),
    Name NVARCHAR(100) NOT NULL,
    Code NVARCHAR(50) NOT NULL,
    Description NVARCHAR(500) NULL,
    MonthlyPrice DECIMAL(18,2) NOT NULL CONSTRAINT DF_SubscriptionPlans_MonthlyPrice DEFAULT 0.00,
    AnnualPrice DECIMAL(18,2) NOT NULL CONSTRAINT DF_SubscriptionPlans_AnnualPrice DEFAULT 0.00,
    MaxProducts INT NOT NULL CONSTRAINT DF_SubscriptionPlans_MaxProducts DEFAULT 500,
    MaxUsers INT NOT NULL CONSTRAINT DF_SubscriptionPlans_MaxUsers DEFAULT 2,
    MaxMonthlyAiScans INT NOT NULL CONSTRAINT DF_SubscriptionPlans_MaxMonthlyAiScans DEFAULT 0,
    MaxBranches INT NOT NULL CONSTRAINT DF_SubscriptionPlans_MaxBranches DEFAULT 1,
    IsActive BIT NOT NULL CONSTRAINT DF_SubscriptionPlans_IsActive DEFAULT 0, -- Hardcoded 0 per ADR-006
    TrialDays INT NOT NULL CONSTRAINT DF_SubscriptionPlans_TrialDays DEFAULT 14,
    CreatedAtUtc DATETIME2 NOT NULL CONSTRAINT DF_SubscriptionPlans_CreatedAtUtc DEFAULT GETUTCDATE(),
    UpdatedAtUtc DATETIME2 NULL,
    CONSTRAINT PK_SubscriptionPlans PRIMARY KEY CLUSTERED (Id),
    CONSTRAINT UQ_SubscriptionPlans_Code UNIQUE NONCLUSTERED (Code),
    CONSTRAINT CK_SubscriptionPlans_Prices CHECK (MonthlyPrice >= 0.00 AND AnnualPrice >= 0.00),
    CONSTRAINT CK_SubscriptionPlans_Limits CHECK (MaxProducts >= -1 AND MaxUsers >= 1 AND MaxMonthlyAiScans >= 0)
);

-- ============================================================================
-- 2. PlanFeatures (Platform Entitlement Mapping)
-- ============================================================================
CREATE TABLE dbo.PlanFeatures (
    Id UNIQUEIDENTIFIER NOT NULL CONSTRAINT DF_PlanFeatures_Id DEFAULT NEWSEQUENTIALID(),
    PlanId UNIQUEIDENTIFIER NOT NULL,
    FeatureCode NVARCHAR(100) NOT NULL,
    IsIncluded BIT NOT NULL CONSTRAINT DF_PlanFeatures_IsIncluded DEFAULT 1,
    CreatedAtUtc DATETIME2 NOT NULL CONSTRAINT DF_PlanFeatures_CreatedAtUtc DEFAULT GETUTCDATE(),
    CONSTRAINT PK_PlanFeatures PRIMARY KEY CLUSTERED (Id),
    CONSTRAINT FK_PlanFeatures_SubscriptionPlans FOREIGN KEY (PlanId) 
        REFERENCES dbo.SubscriptionPlans(Id) ON DELETE CASCADE,
    CONSTRAINT UQ_PlanFeatures_PlanId_FeatureCode UNIQUE NONCLUSTERED (PlanId, FeatureCode)
);
CREATE NONCLUSTERED INDEX IX_PlanFeatures_FeatureCode ON dbo.PlanFeatures (FeatureCode) INCLUDE (PlanId, IsIncluded);

-- ============================================================================
-- 3. TenantSubscriptions (Tenant-Scoped Contracts)
-- ============================================================================
CREATE TABLE dbo.TenantSubscriptions (
    Id UNIQUEIDENTIFIER NOT NULL CONSTRAINT DF_TenantSubscriptions_Id DEFAULT NEWSEQUENTIALID(),
    TenantId UNIQUEIDENTIFIER NOT NULL,
    PlanId UNIQUEIDENTIFIER NOT NULL,
    Status NVARCHAR(50) NOT NULL CONSTRAINT DF_TenantSubscriptions_Status DEFAULT 'Draft',
    BillingCycle NVARCHAR(20) NOT NULL CONSTRAINT DF_TenantSubscriptions_BillingCycle DEFAULT 'Monthly',
    StartDateUtc DATETIME2 NOT NULL,
    EndDateUtc DATETIME2 NOT NULL,
    TrialEndsUtc DATETIME2 NULL,
    GracePeriodEndsUtc DATETIME2 NULL,
    AutoRenew BIT NOT NULL CONSTRAINT DF_TenantSubscriptions_AutoRenew DEFAULT 1,
    CancelledAtUtc DATETIME2 NULL,
    CancellationReason NVARCHAR(500) NULL,
    CreatedAtUtc DATETIME2 NOT NULL CONSTRAINT DF_TenantSubscriptions_CreatedAtUtc DEFAULT GETUTCDATE(),
    UpdatedAtUtc DATETIME2 NULL,
    RowVersion ROWVERSION NOT NULL,
    CONSTRAINT PK_TenantSubscriptions PRIMARY KEY CLUSTERED (Id),
    CONSTRAINT FK_TenantSubscriptions_Tenants FOREIGN KEY (TenantId) 
        REFERENCES dbo.Tenants(Id) ON DELETE CASCADE,
    CONSTRAINT FK_TenantSubscriptions_SubscriptionPlans FOREIGN KEY (PlanId) 
        REFERENCES dbo.SubscriptionPlans(Id),
    CONSTRAINT CK_TenantSubscriptions_Status CHECK (Status IN ('Draft', 'Trial', 'Active', 'PastDue', 'Suspended', 'Cancelled', 'Expired')),
    CONSTRAINT CK_TenantSubscriptions_BillingCycle CHECK (BillingCycle IN ('Monthly', 'Annual', 'Lifetime')),
    CONSTRAINT CK_TenantSubscriptions_Dates CHECK (EndDateUtc >= StartDateUtc)
);

CREATE UNIQUE NONCLUSTERED INDEX UQ_TenantSubscriptions_ActiveSubscription 
ON dbo.TenantSubscriptions (TenantId) 
WHERE Status IN ('Trial', 'Active', 'PastDue', 'Suspended');

-- ============================================================================
-- 4. TenantUsageRecords (Atomic Concurrency Counters)
-- ============================================================================
CREATE TABLE dbo.TenantUsageRecords (
    Id UNIQUEIDENTIFIER NOT NULL CONSTRAINT DF_TenantUsageRecords_Id DEFAULT NEWSEQUENTIALID(),
    TenantId UNIQUEIDENTIFIER NOT NULL,
    MetricCode NVARCHAR(50) NOT NULL,
    CurrentUsage INT NOT NULL CONSTRAINT DF_TenantUsageRecords_CurrentUsage DEFAULT 0,
    PeriodStartDateUtc DATETIME2 NOT NULL,
    PeriodEndDateUtc DATETIME2 NOT NULL,
    UpdatedAtUtc DATETIME2 NOT NULL CONSTRAINT DF_TenantUsageRecords_UpdatedAtUtc DEFAULT GETUTCDATE(),
    RowVersion ROWVERSION NOT NULL,
    CONSTRAINT PK_TenantUsageRecords PRIMARY KEY CLUSTERED (Id),
    CONSTRAINT FK_TenantUsageRecords_Tenants FOREIGN KEY (TenantId) 
        REFERENCES dbo.Tenants(Id) ON DELETE CASCADE,
    CONSTRAINT UQ_TenantUsageRecords_Tenant_Metric_Period 
        UNIQUE NONCLUSTERED (TenantId, MetricCode, PeriodStartDateUtc),
    CONSTRAINT CK_TenantUsageRecords_CurrentUsage CHECK (CurrentUsage >= 0),
    CONSTRAINT CK_TenantUsageRecords_Period CHECK (PeriodEndDateUtc >= PeriodStartDateUtc)
);

-- ============================================================================
-- 5. BillingInvoices (Tenant Commercial SaaS Charges)
-- ============================================================================
CREATE TABLE dbo.BillingInvoices (
    Id UNIQUEIDENTIFIER NOT NULL CONSTRAINT DF_BillingInvoices_Id DEFAULT NEWSEQUENTIALID(),
    TenantId UNIQUEIDENTIFIER NOT NULL,
    SubscriptionId UNIQUEIDENTIFIER NOT NULL,
    InvoiceNumber NVARCHAR(50) NOT NULL,
    Amount DECIMAL(18,2) NOT NULL,
    TaxAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_BillingInvoices_TaxAmount DEFAULT 0.00,
    TotalAmount DECIMAL(18,2) NOT NULL,
    Currency NVARCHAR(10) NOT NULL CONSTRAINT DF_BillingInvoices_Currency DEFAULT 'USD',
    Status NVARCHAR(50) NOT NULL CONSTRAINT DF_BillingInvoices_Status DEFAULT 'Draft',
    BillingPeriodStartUtc DATETIME2 NOT NULL,
    BillingPeriodEndUtc DATETIME2 NOT NULL,
    DueDateUtc DATETIME2 NOT NULL,
    PaidAtUtc DATETIME2 NULL,
    PaymentMethod NVARCHAR(50) NULL,
    InvoicePdfUrl NVARCHAR(500) NULL,
    CreatedAtUtc DATETIME2 NOT NULL CONSTRAINT DF_BillingInvoices_CreatedAtUtc DEFAULT GETUTCDATE(),
    CONSTRAINT PK_BillingInvoices PRIMARY KEY CLUSTERED (Id),
    CONSTRAINT FK_BillingInvoices_Tenants FOREIGN KEY (TenantId) 
        REFERENCES dbo.Tenants(Id) ON DELETE CASCADE,
    CONSTRAINT FK_BillingInvoices_TenantSubscriptions FOREIGN KEY (SubscriptionId) 
        REFERENCES dbo.TenantSubscriptions(Id),
    CONSTRAINT UQ_BillingInvoices_InvoiceNumber UNIQUE NONCLUSTERED (InvoiceNumber),
    CONSTRAINT CK_BillingInvoices_Status CHECK (Status IN ('Draft', 'PendingPayment', 'PendingReview', 'Paid', 'Failed', 'Void', 'Refunded')),
    CONSTRAINT CK_BillingInvoices_Amounts CHECK (Amount >= 0.00 AND TaxAmount >= 0.00 AND TotalAmount = (Amount + TaxAmount))
);

-- ============================================================================
-- 6. ManualPaymentConfigurations (Platform Admin Payment Channels)
-- ============================================================================
CREATE TABLE dbo.ManualPaymentConfigurations (
    Id UNIQUEIDENTIFIER NOT NULL CONSTRAINT DF_ManualPaymentConfigurations_Id DEFAULT NEWSEQUENTIALID(),
    MethodCode NVARCHAR(50) NOT NULL, -- 'VodafoneCash', 'InstaPay', 'WhatsApp'
    DisplayName NVARCHAR(100) NOT NULL,
    AccountIdentifier NVARCHAR(150) NOT NULL, -- e.g. '01000000000', 'username@instapay', '+2010...'
    AccountName NVARCHAR(150) NOT NULL, -- e.g. 'Finzone Ltd', 'محمد أحمد'
    Instructions NVARCHAR(2000) NOT NULL,
    IsActive BIT NOT NULL CONSTRAINT DF_ManualPaymentConfigurations_IsActive DEFAULT 1,
    UpdatedAtUtc DATETIME2 NOT NULL CONSTRAINT DF_ManualPaymentConfigurations_UpdatedAtUtc DEFAULT GETUTCDATE(),
    UpdatedByUserId INT NULL,
    CONSTRAINT PK_ManualPaymentConfigurations PRIMARY KEY CLUSTERED (Id),
    CONSTRAINT UQ_ManualPaymentConfigurations_Code UNIQUE NONCLUSTERED (MethodCode),
    CONSTRAINT FK_ManualPaymentConfigurations_AppUsers FOREIGN KEY (UpdatedByUserId) 
        REFERENCES dbo.AppUsers(Id)
);

-- ============================================================================
-- 7. PaymentTransactions (Tenant Payment Attempts & Manual Proof Review)
-- ============================================================================
CREATE TABLE dbo.PaymentTransactions (
    Id UNIQUEIDENTIFIER NOT NULL CONSTRAINT DF_PaymentTransactions_Id DEFAULT NEWSEQUENTIALID(),
    TenantId UNIQUEIDENTIFIER NOT NULL,
    InvoiceId UNIQUEIDENTIFIER NOT NULL,
    TransactionReference NVARCHAR(100) NOT NULL, -- e.g. 'TXN-SUB-20261121-00042'
    ProviderCode NVARCHAR(50) NOT NULL, -- 'VodafoneCash', 'InstaPay', 'WhatsApp', or future 'Paymob'
    ProviderType NVARCHAR(20) NOT NULL CONSTRAINT DF_PaymentTransactions_ProviderType DEFAULT 'Manual', -- 'Manual', 'AutomatedGateway'
    Amount DECIMAL(18,2) NOT NULL,
    Currency NVARCHAR(10) NOT NULL CONSTRAINT DF_PaymentTransactions_Currency DEFAULT 'EGP',
    Status NVARCHAR(50) NOT NULL CONSTRAINT DF_PaymentTransactions_Status DEFAULT 'PendingSubmission',
    
    -- Manual Transfer Proof Submission Fields
    SenderIdentifier NVARCHAR(150) NULL, -- Sender Phone or InstaPay handle
    ExternalReference NVARCHAR(150) NULL, -- Reference number from wallet SMS / bank app
    ProofAttachmentUrl NVARCHAR(500) NULL, -- Image URL of transfer receipt screenshot
    SubmissionNotes NVARCHAR(1000) NULL,
    SubmittedAtUtc DATETIME2 NULL,
    
    -- SuperAdmin Audit & Review Fields
    ReviewedByUserId INT NULL,
    ReviewedAtUtc DATETIME2 NULL,
    ReviewNotes NVARCHAR(1000) NULL, -- Reason for rejection or approval note
    
    CreatedAtUtc DATETIME2 NOT NULL CONSTRAINT DF_PaymentTransactions_CreatedAtUtc DEFAULT GETUTCDATE(),
    UpdatedAtUtc DATETIME2 NULL,
    RowVersion ROWVERSION NOT NULL,
    
    CONSTRAINT PK_PaymentTransactions PRIMARY KEY CLUSTERED (Id),
    CONSTRAINT FK_PaymentTransactions_Tenants FOREIGN KEY (TenantId) 
        REFERENCES dbo.Tenants(Id) ON DELETE CASCADE,
    CONSTRAINT FK_PaymentTransactions_BillingInvoices FOREIGN KEY (InvoiceId) 
        REFERENCES dbo.BillingInvoices(Id),
    CONSTRAINT FK_PaymentTransactions_AppUsers_Reviewer FOREIGN KEY (ReviewedByUserId) 
        REFERENCES dbo.AppUsers(Id),
    CONSTRAINT UQ_PaymentTransactions_Reference UNIQUE NONCLUSTERED (TransactionReference),
    CONSTRAINT CK_PaymentTransactions_Status CHECK (Status IN ('PendingSubmission', 'PendingReview', 'Approved', 'Rejected', 'Cancelled')),
    CONSTRAINT CK_PaymentTransactions_ProviderType CHECK (ProviderType IN ('Manual', 'AutomatedGateway'))
);

CREATE NONCLUSTERED INDEX IX_PaymentTransactions_PendingReview 
ON dbo.PaymentTransactions (Status, SubmittedAtUtc) 
WHERE Status = 'PendingReview';

-- ============================================================================
-- 8. PaymentAuditLogs (Immutable Transaction Lifecycle Audit)
-- ============================================================================
CREATE TABLE dbo.PaymentAuditLogs (
    Id UNIQUEIDENTIFIER NOT NULL CONSTRAINT DF_PaymentAuditLogs_Id DEFAULT NEWSEQUENTIALID(),
    TransactionId UNIQUEIDENTIFIER NOT NULL,
    PreviousStatus NVARCHAR(50) NULL,
    NewStatus NVARCHAR(50) NOT NULL,
    Action NVARCHAR(100) NOT NULL, -- 'Initiated', 'ProofSubmitted', 'Approved', 'Rejected'
    TriggeredByUserId INT NULL,
    Details NVARCHAR(1000) NULL,
    TimestampUtc DATETIME2 NOT NULL CONSTRAINT DF_PaymentAuditLogs_TimestampUtc DEFAULT GETUTCDATE(),
    CONSTRAINT PK_PaymentAuditLogs PRIMARY KEY CLUSTERED (Id),
    CONSTRAINT FK_PaymentAuditLogs_PaymentTransactions FOREIGN KEY (TransactionId) 
        REFERENCES dbo.PaymentTransactions(Id) ON DELETE CASCADE
);

-- ============================================================================
-- NOTE: PaymentWebhookEvents is deferred from Phase 05 database migration.
-- It will be created via an additive migration when the first automated payment
-- gateway (e.g. Paymob, Fawry, Stripe, or Tap) is introduced in a future phase.
-- ============================================================================
```

---

## 4. Initial Seed Data Script (Plans & Manual Payment Methods)

```sql
-- Seed Manual Payment Channels
IF NOT EXISTS (SELECT 1 FROM dbo.ManualPaymentConfigurations WHERE MethodCode = 'VodafoneCash')
BEGIN
    INSERT INTO dbo.ManualPaymentConfigurations (
        MethodCode, DisplayName, AccountIdentifier, AccountName, Instructions, IsActive
    ) VALUES (
        'VodafoneCash', 'فودافون كاش (Vodafone Cash)', '01000000000', 'Finzone Subscriptions',
        'قم بتحويل قيمة الاشتراك إلى محفظة فودافون كاش الموضحة، ثم قم بإدخال رقم الهاتف المحول منه ورفع صورة إيصال التحويل لتأكيد الاشتراك.',
        1
    );
END;

IF NOT EXISTS (SELECT 1 FROM dbo.ManualPaymentConfigurations WHERE MethodCode = 'InstaPay')
BEGIN
    INSERT INTO dbo.ManualPaymentConfigurations (
        MethodCode, DisplayName, AccountIdentifier, AccountName, Instructions, IsActive
    ) VALUES (
        'InstaPay', 'انستاباي (InstaPay)', 'finzone@instapay', 'Finzone Software Solutions',
        'قم بتحويل قيمة الاشتراك عبر تطبيق انستاباي إلى العنوان الموضح (IPA) أو رقم الحساب البنكي، ثم ارفع صورة تأكيد التحويل من التطبيق.',
        1
    );
END;

IF NOT EXISTS (SELECT 1 FROM dbo.ManualPaymentConfigurations WHERE MethodCode = 'WhatsApp')
BEGIN
    INSERT INTO dbo.ManualPaymentConfigurations (
        MethodCode, DisplayName, AccountIdentifier, AccountName, Instructions, IsActive
    ) VALUES (
        'WhatsApp', 'تفعيل مباشر عبر واتساب (WhatsApp Direct)', '+20100000000', 'فريق مبيعات ودعم Finzone',
        'اضغط على زر المحادثة لفتح تطبيق واتساب والتواصل مباشرة مع فريق المبيعات لتفعيل الاشتراك يدوياً وبدء العمل فوراً.',
        1
    );
END;
```
