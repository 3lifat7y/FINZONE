# Phase 09 — AI Integration Infrastructure

**Document:** `09-AI-Infrastructure-Integration.md`  
**Location:** `Implementation-Plans/09-AI-Infrastructure-Integration.md`  
**Status:** Approved Implementation Plan  
**Phase Sequence:** Phase 09 of 16  
**Phase Classification:** Backend-Only (.NET AI Integration Module, External Client, Security Validators, Handover Spec)  
**Frontend Scope:** Zero Direct Frontend Changes (Establishes the API Contracts, Quotas, and Error Formats Consumed by Phase 10 Frontend)  
**Prerequisites:** Phase 08 Existing POS Integration Approved  
**Architectural Invariant:** Finzone Consumes an External AI Service; Finzone Does Not Develop or Host AI Models Internally; Zero Direct Database Access for External Service  

---

## 1. Phase Overview

### 1.1 Objective
Establish the dedicated, secure, resilient, and provider-agnostic **AI Integration Infrastructure** inside the Finzone SaaS platform. This phase prepares the .NET AI Integration Module within the Modular Monolith, establishes the external communication client, configures multi-layer file sanitization and staging, enforces tenant context isolation, checks subscription entitlements and atomic usage quotas, records comprehensive audit logs, and produces the formal **External Service Handover Specification** required by the third-party AI development team.

### 1.2 Architectural Principle & Division of Responsibility
- **Finzone Responsibility:** Infrastructure, secure communication, tenant context resolution, user authentication and authorization, subscription entitlement gating (`ai.invoice_ocr`, `ai.forecasting`), atomic quota tracking, file validation and staging, response validation, error mapping, database persistence, and user interfaces.
- **External AI Service Responsibility:** Development, training, hosting, maintenance, and execution of machine learning models (OCR for Arabic and English documents, document parsing, sales demand forecasting, stockout velocity prediction) conforming strictly to Finzone's API contracts.
- **Provider-Agnostic Design:** The integration layer is decoupled from any specific AI provider or implementation technology, enabling seamless replacement of the external AI service in the future without redesigning or modifying the Finzone backend core.

### 1.3 Current Project Status
- The existing backend does not contain an AI integration module or an external HTTP communication client.
- No database tables exist for logging AI operations or tracking AI scan quotas.
- A Python `.venv` virtual environment exists at the workspace root as legacy scaffolding, but will **not** be used for application development in Finzone.

### 1.4 Expected Outcome
- `.NET AI Integration Module` operational inside the Modular Monolith (`Modules/AI`).
- Public contracts `IAiModule` and `IAiOrchestrationService` defined.
- Resilient `HttpClient` configured with Polly retry, timeout, and circuit breaker policies.
- File security validator enforces MIME type, extension, and Magic-Byte validation before staging or dispatching.
- `AiOperationLogs` entity and table created to audit all AI operations.
- Subscription entitlement and quota checks prevent unauthorized calls or limit breaches.
- Complete, unambiguous **External Service Handover Documentation** produced with all pending contractual items explicitly identified.

---

## 2. Current State Audit

### 2.1 Backend Existing State
- **Application Layer:** `PosSystem.Application` has no AI module or integration services.
- **Infrastructure Layer:** `PosSystem.Infrastructure` lacks resilient HTTP client registrations for AI external dispatching.
- **Persistence:** `ApplicationDbContext` does not include `AiOperationLogs`.

### 2.2 External Boundary State
- The external AI service will be independently developed and delivered by an external team.
- No direct SQL connection string, SQL driver, or database credentials will ever be shared with or accessed by the external AI service.

---

## 3. Scope

### 3.1 Included Work
1. **.NET AI Integration Module (`src/PosSystem.Application/Modules/AI/`):**
   - Implement `IAiModule` and `IAiOrchestrationService`.
   - Bind all outbound AI operations to the authenticated `TenantContext`.
   - Validate user roles and section permissions prior to processing.
   - Enforce Subscription Entitlement checks (`ai.invoice_ocr`, `ai.forecasting`).
   - Validate and atomically decrement monthly usage quotas in `TenantUsageRecords`.
2. **External AI Service Communication Layer:**
   - Configure typed, resilient `HttpClient` (`ExternalAiServiceClient`).
   - Dynamic Base URL configuration via `appsettings.json` / environment variables.
   - Secure authentication via configurable Secret Header or API Key (`X-API-Key` or `X-Finzone-Internal-Key`).
   - Define versioned, provider-agnostic Request and Response DTO contracts in `PosSystem.Application/Contracts/AI/`.
   - Embed correlation IDs (`X-Correlation-ID`) across all outbound requests for end-to-end distributed tracing.
   - Comprehensive response validation, JSON schema verification, and HTTP error code mapping.
   - Configure Polly resilience policies: 3 retries with exponential backoff, 15-second circuit breaker, and strict timeouts.
3. **File Handling & Security Pipeline:**
   - Ingest user files in .NET (Purchase invoice scans/photos).
   - Multi-layer validation: File extension, MIME type, and Magic Bytes (`%PDF` for PDF, `\x89PNG` for PNG, `\xFF\xD8\xFF` for JPEG).
   - Enforce strict file size limits (max 10MB).
   - Secure file staging in tenant-scoped storage paths (`storage/tenants/{tenantId}/ai-staging/{fileGuid}.ext`).
   - Stream files securely to the external service endpoint.
   - Zero cross-tenant data leakage: Files are isolated by tenant directory and access-controlled.
4. **Usage Management & Logging:**
   - Create `AiOperationLog` entity and table in SQL Server.
   - Record `TenantId`, `UserId`, `OperationType`, `Status`, `ExecutionDurationMs`, `ErrorMessage`, and timestamps.
   - Prevent exceeding subscription quota limits by returning `HTTP 429 Too Many Requests`.
5. **External Service Handover Documentation:**
   - Author the formal technical specification required for external provider integration.

### 3.2 Strict Phase 09 Boundaries (Excluded Work)
- **NO Python Project Creation:** Strictly prohibited from creating Python projects, scripts, or virtual environment configurations.
- **NO `AI-Service/` Directory Creation:** Finzone will not create or host a local AI service folder.
- **NO FastAPI Application Authoring:** Finzone is strictly the consumer; server authoring is the external team's responsibility.
- **NO Python Dependency Management:** No `pip install`, no `requirements.txt` changes.
- **NO Internal OCR Engine Development:** Finzone does not implement OCR algorithms, Docling, or PaddleOCR.
- **NO Model Training or Machine Learning:** Finzone does not author, train, fine-tune, or execute ML models.
- **NO Forecasting Algorithm Development:** Time-series analysis and forecasting algorithms are executed exclusively by the external service.

### 3.3 Dependencies & Prerequisites
- Phase 01 Modular Architecture (`Modules/AI` boundary).
- Phase 02 Multi-Tenancy Core (`ITenantContext`).
- Phase 05 Subscription Entitlements (`TenantUsageRecords`, `ISubscriptionContract`).

---

## 4. Architecture Design & Integration Pipeline

### 4.1 Integration Architecture & Security Boundary

```mermaid
graph LR
    subgraph FinzoneMonolith["Finzone .NET 10 Monolith (Consumer)"]
        UI["Angular POS / Purchases UI"] --> Ctrl["AI Integration Controller"]
        Ctrl --> AuthCheck["Auth & TenantContext Validation"]
        AuthCheck --> Entitle["Entitlement & Quota Check (TenantUsageRecords)"]
        Entitle --> Sanitizer["File Sanitizer (MIME & Magic Bytes)"]
        Sanitizer --> Staging["Tenant-Scoped File Staging"]
        Staging --> Orch["AiOrchestrationService"]
        Orch --> Polly["Resilient HttpClient (Polly: Retry, Timeout, Circuit Breaker)"]
        Orch --> DbLog[("SQL Server: AiOperationLogs (Strictly Isolated)")]
    end

    subgraph ExternalBoundary["Secure External API Boundary"]
        Polly -- "HTTPS (API Key + X-Correlation-ID + File/Payload)" --> ExtAI["External AI Service (Third-Party Provider)"]
    end

    classDef secure fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px;
    class FinzoneMonolith secure;
```

### 4.2 Security & Isolation Invariants
1. **Zero Database Access for External Service:** The external AI service has zero database connection strings, zero database credentials, and zero direct network access to Finzone's SQL Server.
2. **Authoritative Mediation:** All external interactions are initiated and validated exclusively by .NET. The external service cannot initiate requests into Finzone.
3. **Tenant Data Anonymization:** Outbound requests transmit only the minimum data required for model inference. Tenant internal IDs, database primary keys, and customer balances are never shared.
4. **Cryptographic Authentication:** Every outbound request carries an API Key or Secret Header (`X-API-Key` or `X-Finzone-Internal-Key`) stored securely in environment variables or Azure Key Vault.

---

## 5. Database Design

### 5.1 AI Logging Entity Specification
```sql
CREATE TABLE AiOperationLogs (
    Id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    TenantId UNIQUEIDENTIFIER NOT NULL,
    UserId UNIQUEIDENTIFIER NOT NULL,
    OperationType NVARCHAR(50) NOT NULL, -- "InvoiceOcr", "SalesForecasting", "StockoutPrediction"
    Status NVARCHAR(50) NOT NULL,        -- "Pending", "Completed", "Failed", "QuotaExceeded"
    ExecutionDurationMs INT NOT NULL,
    ErrorMessage NVARCHAR(MAX) NULL,
    CorrelationId NVARCHAR(100) NULL,
    CreatedAtUtc DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
    CONSTRAINT FK_AiOperationLogs_Tenants FOREIGN KEY (TenantId) REFERENCES Tenants(Id) ON DELETE CASCADE
);

CREATE INDEX IX_AiOperationLogs_TenantId_CreatedAtUtc ON AiOperationLogs(TenantId, CreatedAtUtc);
```

---

## 6. Backend Implementation

### 6.1 Core Abstractions (`PosSystem.Application/Contracts/AI/`)
1. **`IAiModule.cs`:** Public interface for the AI Integration Module within the Modular Monolith.
2. **`IAiOrchestrationService.cs`:**
   ```csharp
   public interface IAiOrchestrationService
   {
       Task<OcrExtractionResultDto> DispatchInvoiceOcrAsync(
           Stream fileStream, 
           string fileName, 
           string contentType, 
           CancellationToken ct = default);

       Task<SalesForecastResultDto> DispatchSalesForecastAsync(
           SalesForecastRequestDto request, 
           CancellationToken ct = default);

       Task<StockoutPredictionResultDto> DispatchStockoutPredictionAsync(
           StockoutPredictionRequestDto request, 
           CancellationToken ct = default);

       Task<bool> CheckServiceHealthAsync(CancellationToken ct = default);
   }
   ```

### 6.2 Resilient External Client (`PosSystem.Infrastructure/Services/ExternalAiServiceClient.cs`)
- Registered via `IHttpClientFactory` with Polly resilience:
  ```csharp
  services.AddHttpClient("ExternalAiServiceClient", (sp, client) =>
  {
      var config = sp.GetRequiredService<IConfiguration>();
      client.BaseAddress = new Uri(config["ExternalAiService:BaseUrl"] ?? "https://api.external-ai.provider.com");
      client.DefaultRequestHeaders.Add("X-API-Key", config["ExternalAiService:ApiKey"]);
      client.Timeout = TimeSpan.FromSeconds(config.GetValue<int>("ExternalAiService:TimeoutSeconds", 30));
  })
  .AddStandardResilienceHandler(options =>
  {
      options.Retry.MaxRetryAttempts = 3;
      options.Retry.BackoffType = DelayBackoffType.Exponential;
      options.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(15);
  });
  ```

### 6.3 Multi-Layer File Sanitizer (`FileSecurityValidator.cs`)
- Validates that uploaded file bytes strictly match allowed image/document formats:
  - PDF: Starts with `%PDF` (`0x25, 0x50, 0x44, 0x46`).
  - PNG: Starts with `\x89PNG\r\n\x1a\n` (`0x89, 0x50, 0x4E, 0x47`).
  - JPEG: Starts with `\xFF\xD8\xFF`.
- Rejects files with mismatched extensions or disguised executables (`ValidationException`).
- Rejects files exceeding the 10MB limit.

---

## 7. External Service Handover Documentation (Integration Contract)

The following contract specification defines the exact interface required from the external AI provider:

```markdown
# External AI Service Handover Specification
Target Audience: Third-Party External AI Development Team
Consumer: Finzone Multi-Tenant POS SaaS Platform

1. Service Hosting & Base URL
   - Base URL: Configurable via Finzone settings [Pending External Provider Agreement].
   - Protocol: HTTPS mandatory for all environments except local mock testing.

2. Authentication
   - Mechanism: Header-based API Key or Secret Token [Pending External Provider Agreement].
   - Header Name: `X-API-Key` (or agreed alternative, e.g. `X-Finzone-Internal-Key`).
   - Scope: Shared secret or tenant-mapped token.

3. Required Endpoints
   - GET /health
     - Purpose: Liveness & readiness probe.
     - Expected Response: 200 OK, JSON: { "status": "healthy", "version": "1.0.0" }
   - POST /api/v1/ocr/process
     - Purpose: Multipart/form-data upload of supplier invoice.
     - Request: form-data with "file" parameter (PDF/PNG/JPEG, max 10MB).
     - Expected Response: 200 OK, JSON containing structured invoice fields and line items.
   - POST /api/v1/forecast/sales
     - Purpose: Product demand forecasting.
     - Request: JSON array of historical sales data points per product.
     - Expected Response: 200 OK, JSON demand projections per product.
   - POST /api/v1/forecast/stockout
     - Purpose: Stockout velocity prediction.
     - Request: JSON array of inventory balances and historical sales velocity.
     - Expected Response: 200 OK, JSON prioritized stockout risk list.

4. Error Response Contract
   - All error responses must return standard JSON format:
     {
       "code": "STRING_ERROR_CODE",
       "message": "Human readable error description",
       "details": [ ... ]
     }
   - Standard HTTP Status Codes: 400 Bad Request, 401 Unauthorized, 415 Unsupported Media Type, 422 Unprocessable Entity, 500 Internal Error, 503 Service Unavailable.

5. Performance & SLA Expectations
   - Invoice OCR Latency Target: < 4.0 seconds for standard 1-2 page documents [Pending External Provider Agreement].
   - Forecasting Latency Target: < 5.0 seconds [Pending External Provider Agreement].
   - Availability Target: 99.9% uptime.

6. Required Environment Variables (Finzone Side)
   - `EXTERNAL_AI_SERVICE_BASE_URL`
   - `EXTERNAL_AI_SERVICE_API_KEY`
   - `EXTERNAL_AI_SERVICE_TIMEOUT_SECONDS`
```

---

## 8. Industry Impact

- **Uniform Integration Pipeline:** All industry-specific AI workloads (Supermarket bulk invoices, Pharmacy batch tracking OCR, Restaurant inventory forecasting) leverage the exact same resilient integration pipeline.
- The external AI service handles industry-specific parsing heuristics without requiring custom backend code in Finzone.

---

## 9. File Change Matrix

| File Path | Action | Responsible Module | Reason | Expected Changes | Risk |
|:---|:---|:---|:---|:---|:---|
| `Backend/src/PosSystem.Domain/Entities/AiOperationLog.cs` | Create | AI | Domain Entity | Entity for auditing AI operations and execution times | Low |
| `Backend/src/PosSystem.Application/Contracts/AI/IAiModule.cs` | Create | AI | Contract | Public module interface for Modular Monolith | Low |
| `Backend/src/PosSystem.Application/Contracts/AI/IAiOrchestrationService.cs` | Create | AI | Contract | Public orchestration interface | Low |
| `Backend/src/PosSystem.Application/Contracts/AI/Dtos/OcrExtractionResultDto.cs` | Create | AI | DTO | Provider-agnostic DTO for OCR extraction results | Low |
| `Backend/src/PosSystem.Application/Contracts/AI/Dtos/SalesForecastResultDto.cs` | Create | AI | DTO | Provider-agnostic DTO for sales forecast | Low |
| `Backend/src/PosSystem.Application/Contracts/AI/Dtos/StockoutPredictionResultDto.cs` | Create | AI | DTO | Provider-agnostic DTO for stockout risk | Low |
| `Backend/src/PosSystem.Infrastructure/Services/AiOrchestrationService.cs` | Create | AI / Infra | Orchestrator | Coordinates validation, quota, and external call | Medium |
| `Backend/src/PosSystem.Infrastructure/Services/ExternalAiServiceClient.cs` | Create | AI / Infra | HTTP Client | Resilient communication client with Polly | Medium |
| `Backend/src/PosSystem.Infrastructure/Common/FileSecurityValidator.cs` | Create | AI / Security | Sanitizer | Multi-layer MIME and Magic-Byte validation | Low |
| `Backend/src/PosSystem.Infrastructure/Persistence/Configurations/AiOperationLogConfiguration.cs` | Create | Infrastructure | EF Mapping | Entity configuration and index for AiOperationLog | Low |
| `Backend/src/PosSystem.Api/Controllers/AiIntegrationController.cs` | Create | Api | Controller | Health and integration diagnostic endpoints | Low |

---

## 10. Implementation Task Breakdown

- **Task 09.1:** Create `AiOperationLog` domain entity, EF Core configuration, and migration mapping.
- **Task 09.2:** Define public contracts (`IAiModule`, `IAiOrchestrationService`, DTOs) in `PosSystem.Application/Contracts/AI/`.
- **Task 09.3:** Implement `FileSecurityValidator` enforcing extension, MIME, and Magic-Byte inspection for PDF, PNG, and JPEG.
- **Task 09.4:** Implement `ExternalAiServiceClient` with Polly retries, exponential backoff, timeout, and circuit breaker.
- **Task 09.5:** Implement `AiOrchestrationService` coordinating tenant context, entitlement check, quota decrement, file staging, and dispatching.
- **Task 09.6:** Create `AiIntegrationController` with diagnostic `/api/ai/health` endpoint.
- **Task 09.7:** Finalize the External Service Handover Specification document.
- **Task 09.8:** Author automated unit and integration tests using a mocked external HTTP server verifying quota enforcement, security validation, and circuit breaker behavior.

---

## 11. Testing Strategy

1. **Quota & Entitlement Enforcement Test:**
   - Configure Tenant with Starter plan (lacks `ai.invoice_ocr`).
   - Dispatch OCR request -> Assert `HTTP 403 Forbidden` (`FEATURE_NOT_ENTITLED`).
   - Configure Tenant with exhausted quota -> Dispatch request -> Assert `HTTP 429 Too Many Requests` (`AI_QUOTA_EXCEEDED`).
2. **File Magic-Byte Validation Test:**
   - Upload executable payload disguised as `invoice.pdf` -> Assert `FileSecurityValidator` detects mismatch and throws `ValidationException`.
   - Upload valid PDF/PNG/JPEG -> Assert validation passes.
   - Upload file > 10MB -> Assert validation fails with size limit error.
3. **External Service Resilience Test:**
   - Simulate external service returning HTTP 500 -> Assert Polly retries 3 times with exponential backoff before reporting failure.
   - Simulate external service complete outage -> Assert circuit breaker opens and rejects subsequent requests fast without thread starvation.
4. **Provider-Agnostic Contract Mapping Test:**
   - Mock external service response matching contract schema -> Verify `AiOrchestrationService` maps data into DTO cleanly.

---

## 12. Acceptance Criteria

1. .NET AI Integration Module compiles cleanly within the Modular Monolith with zero warnings or errors.
2. External AI service Base URL, API Key, and timeouts are fully configurable via settings without code changes.
3. Zero Python code, zero Python project files, and zero machine learning models are created inside the Finzone repository.
4. File security validator successfully detects and blocks invalid magic bytes and oversized files.
5. All AI operations enforce tenant isolation, subscription entitlements, and atomic monthly quotas.
6. All AI requests, durations, statuses, and error messages are recorded in `AiOperationLogs`.
7. External Service Handover Documentation is finalized, with pending provider agreements explicitly identified.

---

## 13. Risks and Mitigations

| Risk | Severity | Mitigation Strategy |
|:---|:---|:---|
| External AI service downtime | High | Polly circuit breaker prevents thread pool exhaustion; POS operations remain completely independent. |
| External API contract changes | Medium | Versioned API paths (`/v1/`) and independent internal DTOs decouple Finzone from external schema modifications. |
| Malicious file upload via OCR endpoint | High | Strict Magic-Byte header inspection and tenant-isolated file staging before dispatching. |
| Quota tracking race conditions | Medium | Atomic SQL update on `TenantUsageRecords` with row-level locking. |

---

## 14. Documentation Requirements

- External AI Service Handover Specification & Integration Contract.
- File Security & Magic-Byte Validation Technical Standard.
- AI Quota & Entitlement Governance Guide.

---

## 15. Phase Closure Report & Definition of Done

Phase 09 is complete when:
- .NET AI integration infrastructure is fully built and tested against a mock external service.
- File security and quota tracking pipelines pass 100% of automated tests.
- Zero internal AI model or Python dependencies exist in the Finzone codebase.
- External Service Handover Specification is signed off and ready for delivery to the external AI development team.
- Phase 09 Completion Report is approved before proceeding to Phase 10.
