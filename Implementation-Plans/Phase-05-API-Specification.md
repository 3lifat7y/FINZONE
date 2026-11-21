# Finzone — Phase 05 API Specification
## RESTful Endpoints, Manual Payment Workflow Contracts, Admin Review APIs, and DTO Specifications

**Document:** `Phase-05-API-Specification.md`  
**Location:** `Implementation-Plans/Phase-05-API-Specification.md`  
**Phase:** Phase 05 — Subscription & Entitlements  
**Status:** ARCHITECTURE PLAN READY — PAYMENT ARCHITECTURE UPDATED — PENDING OWNER APPROVAL  
**Date:** November 21, 2026  
**Architect:** Senior .NET 10 Solution Architect & API Specialist  
**Standard:** OpenAPI 3.0 / RFC 7807 Problem Details  
**Authentication:** JWT Bearer (Phase 04 `TerminalSessions`) + Tenant Context (`ITenantContext`)

---

## 1. Overview & General Conventions

- **Base Route Structure:**
  - Tenant-Scoped Endpoints: `/api/tenant/subscription`, `/api/tenant/usage`, `/api/tenant/invoices`, `/api/tenant/payments` (strictly scoped to `TenantId`).
  - Platform-Scoped Endpoints: `/api/platform/subscription-plans`, `/api/platform/manual-payments`, `/api/platform/payment-reviews` (restricted to `PlatformRoles.SuperAdmin`).
  - Future Webhook Ingress: `/api/webhooks/payments/{provider}` (infrastructure contract for future automated gateways; deferred from Phase 05 launch).
- **Date Format:** ISO 8601 UTC (`YYYY-MM-DDTHH:mm:ss.fffZ`).
- **Standard Numeric Formatting:** JSON decimals for financial amounts (e.g. `490.00`) and integers for quotas. Western Arabic digits (`0-9`) rendered in frontend UI.
- **Error Response Protocol:** RFC 7807 Problem Details for all 4xx/5xx responses.

---

## 2. Tenant Subscription & Usage APIs (`/api/tenant/*`)

### 2.1 Get Current Tenant Subscription
Retrieves active plan details, lifecycle status, cycle dates, and entitled feature flags.

- **HTTP Verb & Route:** `GET /api/tenant/subscription`
- **Authorization:** `TenantOwner`, `StoreManager`, `Cashier`, `StockClerk` (read-only for all store members).
- **Success Response (`200 OK`):**
  ```json
  {
    "id": "e4a7f052-7b83-4c91-a201-49b068213e4b",
    "tenantId": "c1f85d24-699a-4712-bf96-98a44b917300",
    "status": "Active",
    "billingCycle": "Monthly",
    "startDateUtc": "2026-11-01T00:00:00Z",
    "endDateUtc": "2026-12-01T00:00:00Z",
    "trialEndsUtc": null,
    "gracePeriodEndsUtc": null,
    "autoRenew": true,
    "plan": {
      "id": "b3e21540-192a-4281-9b62-10874c4316d9",
      "name": "Professional Plan",
      "code": "Professional",
      "monthlyPrice": 49.00,
      "annualPrice": 490.00,
      "maxProducts": 2500,
      "maxUsers": 5,
      "maxMonthlyAiScans": 50
    },
    "features": [
      "pos.sales_checkout",
      "pos.barcode_scanning",
      "inventory.basic_tracking",
      "reports.daily_sales_summary",
      "product.variants",
      "inventory.batches",
      "inventory.expiry",
      "pos.credit_sales",
      "reports.profit_and_loss",
      "ai.invoice_ocr"
    ]
  }
  ```

---

### 2.2 Get Current Usage & Quota Summary
- **HTTP Verb & Route:** `GET /api/tenant/usage/summary`
- **Authorization:** `TenantOwner`, `StoreManager`
- **Success Response (`200 OK`):**
  ```json
  {
    "tenantId": "c1f85d24-699a-4712-bf96-98a44b917300",
    "planCode": "Professional",
    "metrics": [
      {
        "metricCode": "ActiveProducts",
        "displayName": "Active Products in Catalog",
        "metricType": "Gauge",
        "currentUsage": 1840,
        "maxLimit": 2500,
        "percentageUsed": 73.6,
        "isExhausted": false
      },
      {
        "metricCode": "ActiveUsers",
        "displayName": "Active Store Cashiers & Staff",
        "metricType": "Gauge",
        "currentUsage": 4,
        "maxLimit": 5,
        "percentageUsed": 80.0,
        "isExhausted": false
      },
      {
        "metricCode": "MonthlyAiScans",
        "displayName": "Monthly Supplier Invoice AI Scans",
        "metricType": "Metered",
        "currentUsage": 38,
        "maxLimit": 50,
        "percentageUsed": 76.0,
        "isExhausted": false,
        "periodEndDateUtc": "2026-11-30T23:59:59Z"
      }
    ]
  }
  ```

---

## 3. Active Manual Payment APIs (`/api/tenant/payments/*`)

### 3.1 Get Available Payment Methods
Retrieves configured manual payment channels (Vodafone Cash, InstaPay, WhatsApp) with transfer details.

- **HTTP Verb & Route:** `GET /api/tenant/payments/methods`
- **Authorization:** `TenantOwner` strictly.
- **Success Response (`200 OK`):**
  ```json
  [
    {
      "methodCode": "VodafoneCash",
      "displayName": "فودافون كاش (Vodafone Cash)",
      "accountIdentifier": "01012345678",
      "accountName": "Finzone Subscriptions",
      "instructions": "قم بالتحويل لرقم المحفظة الموضح ثم ارفع صورة الإيصال ورقم هاتفك المحول منه لتأكيد السداد.",
      "requiresProofSubmission": true
    },
    {
      "methodCode": "InstaPay",
      "displayName": "انستاباي (InstaPay)",
      "accountIdentifier": "finzone@instapay",
      "accountName": "Finzone Software Solutions",
      "instructions": "قم بالتحويل عبر تطبيق انستاباي إلى العنوان الموضح ثم ارفع لقطة شاشة التأكيد مع الرقم المرجعي.",
      "requiresProofSubmission": true
    },
    {
      "methodCode": "WhatsApp",
      "displayName": "تفعيل مباشر عبر واتساب (WhatsApp Direct)",
      "accountIdentifier": "+201012345678",
      "accountName": "فريق مبيعات ودعم Finzone",
      "instructions": "تواصل مباشرة مع فريق المبيعات لتفعيل اشتراكك يدوياً.",
      "requiresProofSubmission": false
    }
  ]
  ```

---

### 3.2 Initiate Manual Payment
Creates a pending `PaymentTransaction` linked to a billing invoice.

- **HTTP Verb & Route:** `POST /api/tenant/invoices/{id}/initiate-payment`
- **Authorization:** `TenantOwner` strictly.
- **Request Body (`InitiatePaymentRequestDto`):**
  ```json
  {
    "methodCode": "VodafoneCash"
  }
  ```
- **Success Response (`200 OK` — `PaymentInitiationResultDto`):**
  ```json
  {
    "transactionReference": "TXN-SUB-20261121-00042",
    "invoiceId": "f723da19-9011-4771-a010-84a1e94119d2",
    "methodCode": "VodafoneCash",
    "amountDue": 490.00,
    "currency": "EGP",
    "recipientIdentifier": "01012345678",
    "recipientName": "Finzone Subscriptions",
    "instructions": "قم بالتحويل لرقم المحفظة الموضح ثم ارفع صورة الإيصال ورقم هاتفك المحول منه.",
    "whatsAppDirectUrl": null,
    "status": "PendingSubmission"
  }
  ```
  *(Note: If `methodCode == "WhatsApp"`, `whatsAppDirectUrl` contains a non-sensitive contact inquiry link: `https://wa.me/+2010...?text=مرحبا%20أرغب%20في%20الاستفسار%20عن%20اشتراك%20متجر%20الياسمين%20في%20خطة%20المحترفين`. Under no circumstances shall WhatsApp links contain payment secrets, auth tokens, or sensitive financial data).*

---

### 3.3 Submit Manual Payment Proof
Tenant submits proof of external transfer for administrative review.
*(Note: Manual payment proof submission is dedicated strictly to manual transfers like Vodafone Cash and InstaPay, completely decoupled from future gateway webhook processing).*

- **HTTP Verb & Route:** `POST /api/tenant/payments/{transactionRef}/submit-proof`
- **Authorization:** `TenantOwner` strictly.
- **Request Body (`SubmitPaymentProofDto`):**
  ```json
  {
    "senderIdentifier": "01098765432",
    "externalReference": "VF-981240182",
    "proofAttachmentUrl": "https://storage.finzone.io/tenants/proofs/proof-00042.jpg",
    "submissionNotes": "تم التحويل بنجاح في تمام الساعة 5:30 مساءً"
  }
  ```
- **Validation Rules:**
  - `senderIdentifier`: Required, max 150 characters.
  - `externalReference`: Required, max 150 characters.
  - `proofAttachmentUrl`: Required, valid URL format.
- **Success Response (`200 OK`):**
  ```json
  {
    "transactionReference": "TXN-SUB-20261121-00042",
    "status": "PendingReview",
    "submittedAtUtc": "2026-11-21T17:40:00Z",
    "message": "تم استلام إثبات الدفع بنجاح وجارٍ مراجعته من قبل إدارة المنصة لتفعيل الاشتراك."
  }
  ```

---

### 3.4 Check Payment Transaction Status
- **HTTP Verb & Route:** `GET /api/tenant/payments/{transactionRef}`
- **Authorization:** `TenantOwner` strictly.
- **Success Response (`200 OK`):**
  ```json
  {
    "transactionReference": "TXN-SUB-20261121-00042",
    "methodCode": "VodafoneCash",
    "amount": 490.00,
    "currency": "EGP",
    "status": "Approved",
    "submittedAtUtc": "2026-11-21T17:40:00Z",
    "reviewedAtUtc": "2026-11-21T17:45:00Z",
    "reviewNotes": "تم تأكيد استلام المبلغ بالكامل."
  }
  ```

---

## 4. Platform Administration & Review APIs (`/api/platform/*`)

### 4.1 Configure Manual Payment Details
Allows Platform SuperAdmin to set or update wallet numbers, InstaPay address, and instructions.

- **HTTP Verb & Route:** `PUT /api/platform/manual-payments/config/{methodCode}`
- **Authorization:** `PlatformRoles.SuperAdmin` strictly.
- **Request Body (`UpdateManualPaymentConfigDto`):**
  ```json
  {
    "accountIdentifier": "01012345678",
    "accountName": "Finzone Subscriptions Ltd",
    "instructions": "قم بالتحويل إلى رقم المحفظة...",
    "isActive": true
  }
  ```
- **Success Response (`200 OK`):**
  ```json
  {
    "methodCode": "VodafoneCash",
    "accountIdentifier": "01012345678",
    "accountName": "Finzone Subscriptions Ltd",
    "isActive": true,
    "updatedAtUtc": "2026-11-21T17:45:00Z"
  }
  ```

---

### 4.2 List Payments Awaiting Administrative Review
- **HTTP Verb & Route:** `GET /api/platform/payments/pending-review?page=1&pageSize=20`
- **Authorization:** `PlatformRoles.SuperAdmin` strictly.
- **Success Response (`200 OK`):**
  ```json
  {
    "items": [
      {
        "id": "9a12e301-4122-4811-b012-98e1f02194b1",
        "tenantId": "c1f85d24-699a-4712-bf96-98a44b917300",
        "tenantName": "متجر الياسمين للعطور",
        "invoiceNumber": "INV-SUB-2026-00042",
        "transactionReference": "TXN-SUB-20261121-00042",
        "providerCode": "VodafoneCash",
        "amount": 490.00,
        "currency": "EGP",
        "senderIdentifier": "01098765432",
        "externalReference": "VF-981240182",
        "proofAttachmentUrl": "https://storage.finzone.io/tenants/proofs/proof-00042.jpg",
        "submissionNotes": "تم التحويل بنجاح",
        "submittedAtUtc": "2026-11-21T17:40:00Z"
      }
    ],
    "totalCount": 1
  }
  ```

---

### 4.3 Approve Manual Payment (Subscription Activation Trigger)
Atomically approves payment, settles invoice, activates subscription, and invalidates entitlement cache.

- **HTTP Verb & Route:** `POST /api/platform/payments/{id}/approve`
- **Authorization:** `PlatformRoles.SuperAdmin` strictly.
- **Request Body:**
  ```json
  {
    "approvalNotes": "تم التحقق من كشف حساب فودافون كاش ومطابقة المبلغ."
  }
  ```
- **Success Response (`200 OK`):**
  ```json
  {
    "transactionId": "9a12e301-4122-4811-b012-98e1f02194b1",
    "status": "Approved",
    "subscriptionStatus": "Active",
    "activatedUntilUtc": "2027-11-21T17:45:00Z",
    "reviewedAtUtc": "2026-11-21T17:45:00Z"
  }
  ```

---

### 4.4 Reject Manual Payment
Rejects invalid or unverified submission with explicit reason.

- **HTTP Verb & Route:** `POST /api/platform/payments/{id}/reject`
- **Authorization:** `PlatformRoles.SuperAdmin` strictly.
- **Request Body:**
  ```json
  {
    "rejectionReason": "الرقم المرجعي غير موجود في سجلات المحفظة، يرجى إعادة التأكد من العملية."
  }
  ```
- **Success Response (`200 OK`):**
  ```json
  {
    "transactionId": "9a12e301-4122-4811-b012-98e1f02194b1",
    "status": "Rejected",
    "rejectionReason": "الرقم المرجعي غير موجود في سجلات المحفظة، يرجى إعادة التأكد من العملية.",
    "reviewedAtUtc": "2026-11-21T17:45:00Z"
  }
  ```

---

### 4.5 Grant Administrative Subscription (Commercial / WhatsApp Override)
Separates administrative commercial activation (e.g., from WhatsApp inquiry, trial extension, or offline commercial agreement) from financial payment settlement. Never records a fake `Paid` invoice or fabricated financial receipt when no real funds were received in platform accounts.

- **HTTP Verb & Route:** `POST /api/platform/tenants/{tenantId}/grant-subscription`
- **Authorization:** `PlatformRoles.SuperAdmin` strictly.
- **Request Body (`GrantSubscriptionRequestDto`):**
  ```json
  {
    "planCode": "Professional",
    "durationDays": 30,
    "grantReason": "اتفاق تجاري عبر واتساب مع مالك المتجر للتجربة الموسعة"
  }
  ```
- **Success Response (`200 OK`):**
  ```json
  {
    "tenantId": "c1f85d24-699a-4712-bf96-98a44b917300",
    "status": "Active",
    "planCode": "Professional",
    "startDateUtc": "2026-11-21T17:45:00Z",
    "endDateUtc": "2026-12-21T17:45:00Z",
    "message": "تم منح الاشتراك الإداري بنجاح وتحديث الصلاحيات دون تسجيل حركة مالية وهمية."
  }
  ```

---

## 5. Standard Error Codes Catalog

| Error Code | HTTP Status | Description & Cause |
|:---|:---:|:---|
| `FEATURE_NOT_SUPPORTED_BY_INDUSTRY` | `403` | Feature cannot be enabled for the tenant's registered business category. |
| `FEATURE_REQUIRES_PLAN_UPGRADE` | `403` | Current subscription plan does not authorize this feature. |
| `FEATURE_DISABLED_IN_STORE_SETTINGS` | `400` | Feature is entitled by plan but turned off in store settings. |
| `PERMISSION_DENIED` | `403` | Staff member's `TenantMembership` lacks the required operational role/permission. |
| `USAGE_QUOTA_EXCEEDED` | `429` | Resource ceiling reached (e.g. maximum active products or staff headcount). |
| `PAYMENT_TRANSACTION_NOT_FOUND` | `404` | Specified transaction reference does not exist. |
| `PAYMENT_ALREADY_REVIEWED` | `400` | Transaction has already been approved or rejected. |
| `PROOF_SUBMISSION_INVALID` | `422` | Transfer sender ID or receipt URL missing or invalid. |
| `PLAN_NOT_COMMERCIALLY_ACTIVE` | `400` | Attempted to select or charge against an inactive/draft subscription tier. |
| `SUBSCRIPTION_SUSPENDED` | `403` | Tenant operations are frozen due to elapsed past-due grace period. |
