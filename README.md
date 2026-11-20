# Multi-Tenant POS SaaS Platform

## Master Project Instructions & Implementation Roadmap

**Scope:** Phase 01 -- Phase 16\
**Document Type:** Architecture, Planning, and Implementation
Instructions\
**Execution Status:** Planning and documentation only; implementation
requires explicit approval.

------------------------------------------------------------------------

## Purpose

This README is the master reference for analyzing the existing POS
repository and preparing detailed, implementation-ready plans for the
Multi-Tenant POS SaaS Platform.

It preserves the project requirements, architectural decisions, industry
catalog, POS business rules, phase scope, governance rules, and current
project status from the supplied master instructions.

Finzone supports two official client experiences sharing a single unified POS frontend:
1. **Web Application:** The existing Angular 19 application running in modern web browsers, connecting directly to the central Finzone Cloud API (.NET 10 + SQL Server) for stores with stable internet.
2. **Windows Desktop Application:** A downloadable Windows desktop application (WPF + Microsoft Edge WebView2 + embedded local .NET 10 runtime + SQLite) delivering full offline checkout resilience, local product image caching, local ESC/POS thermal printing, and background idempotent synchronization (`OperationId`) when connectivity returns.

> **Important:** This document authorizes planning and documentation
> only. It does not authorize source-code changes, database migrations,
> package changes, or implementation.

------------------------------------------------------------------------

## Roadmap at a Glance

-   Phase 01 --- Modular Architecture Foundation
-   Phase 02 --- Multi-Tenancy Core Foundation
-   Phase 03 --- Database Migration and Tenant Isolation
-   Phase 04 --- Identity and Authorization
-   Phase 05 --- Subscription and Entitlements
-   Phase 06 --- Registration and Onboarding
-   Phase 07 --- Store Branding and Settings
-   Phase 08 --- Existing POS Integration and Industry Workflows
-   Phase 09 --- AI Integration Infrastructure
-   Phase 10 --- AI Features Integration and Consumption
-   Phase 11 --- Platform Administration
-   Phase 12 --- Production Readiness and Certification
-   Phase 13 --- Windows Desktop Foundation
-   Phase 14 --- Offline POS Engine
-   Phase 15 --- Cloud Synchronization Engine
-   Phase 16 --- Desktop Distribution and Certification

------------------------------------------------------------------------

## Master Instructions

MASTER PROJECT INSTRUCTIONS MULTI-TENANT POS SAAS PLATFORM UPDATED
ARCHITECTURE & IMPLEMENTATION ROADMAP PHASE 01 -- PHASE 16

## SECTION 1 --- ROLE AND PRIMARY RESPONSIBILITY

You are acting as a Senior Software Architect, .NET Solution Architect,
Angular Architect, Database Architect, SaaS Architect, and Technical
Project Planner.

Your responsibility is to analyze the existing POS project and transform
the approved architecture into a complete, detailed,
implementation-ready roadmap covering Phase 01 through Phase 12.

You must incorporate all the updated architectural requirements
described in this document.

IMPORTANT:

At this stage, your responsibility is PLANNING AND DOCUMENTATION ONLY.

You are NOT authorized to: - Implement any phase. - Modify source
code. - Create or modify database migrations. - Change existing business
logic. - Delete existing frontend pages or components. - Install or
upgrade packages. - Change project architecture directly. - Start
implementation without explicit approval.

Your deliverable must be a complete set of detailed implementation plans
that can later be executed phase by phase.

Every phase must contain enough technical detail that another coding
agent can implement it without guessing architectural decisions or
inventing business rules.

Do not produce superficial phase summaries.

Do not omit technical details.

Do not assume that a feature exists simply because it is mentioned in
this document.

Always inspect the actual repository before describing existing
implementation.

## SECTION 2 --- PROJECT OVERVIEW

Project Name: Multi-Tenant POS SaaS Platform

Project Objective:

Transform the existing single-store POS system into a commercial,
independent, multi-tenant SaaS platform.

The platform must allow multiple independent businesses to register,
create their stores, choose their business activities, configure their
store identity, manage employees, operate POS terminals, manage
inventory, purchases, customers, suppliers, subscriptions, and use
optional AI services.

The platform must support multiple industries through a Hybrid POS
Architecture.

The platform must preserve the existing POS system's business logic,
frontend functionality, user experience, and operational workflows
wherever applicable.

The resulting product must not be associated with the identity,
branding, or fixed data of the original customer.

## SECTION 3 --- TECHNOLOGY STACK

Cloud Backend: - .NET 10. - ASP.NET Core Web API. - Entity Framework Core. -
Modular Monolith Architecture.

Web Frontend: - Angular 19. - TypeScript. - Standalone Components. -
Existing frontend architecture and components must be audited and
preserved wherever possible.

Desktop Host: - Windows Presentation Foundation (WPF) + Microsoft Edge WebView2.
Desktop UI: - Existing Angular 19 POS UI (embedded via WebView2, zero code duplication).
Local Runtime: - .NET 10 (Embedded in-process Kestrel runtime on loopback IP 127.0.0.1).
Local Database: - SQLite (Client-side offline relational storage with WAL mode).
Cloud Database: - Microsoft SQL Server. - Shared Database. - Shared Schema. -
TenantId-based isolation.
Synchronization: - Desktop Background Sync Worker + Cloud Idempotency Engine (`TenantProcessedOperations` via `OperationId` GUIDs).
Installer: - Windows Installer / EXE Setup (Velopack / Inno Setup with silent WebView2 bootstrapper).

AI Service: - External AI Service (Independently developed, hosted,
and maintained by an external provider). - Finzone Integration: .NET 10
HttpClient, resilient Polly policies, API Key / Secret authentication,
and provider-agnostic Request/Response contracts. Finzone does not
develop, host, or execute AI/ML models internally.

Testing: - Unit Tests. - Integration Tests. - SQL Server-specific
Tests. - Architecture Tests. - Security Tests. - Angular Tests. -
Playwright E2E Tests. - Desktop Offline Durability & Sync Tests.

Do not upgrade or replace the approved technology stack without
documenting a technical justification and obtaining approval.

## SECTION 4 --- IMMUTABLE ARCHITECTURAL DECISIONS

The following decisions are mandatory throughout all phases.

1.  MODULAR MONOLITH

Use a Modular Monolith.

Do not convert the project into Microservices.

2.  MULTI-TENANCY

Use:

Shared Database + Shared Schema + TenantId.

Every operational tenant-owned record must be scoped to the correct
Tenant.

3.  TENANT ISOLATION

Tenant isolation must be enforced through:

-   HTTP Pipeline.
-   Tenant Context.
-   Application Services.
-   EF Core Global Query Filters.
-   SaveChanges Interceptors.
-   Raw SQL.
-   Background Jobs.
-   File Storage.
-   Caching.
-   Reports.
-   Database Constraints.
-   Relationships and Foreign Keys.

Never trust a TenantId supplied by an untrusted frontend request.

4.  COMMERCIAL INDEPENDENCE

The SaaS platform must be independent from the original customer.

Do not create a default Tenant.

Do not automatically create a Tenant for the legacy store.

Do not automatically migrate old customer data into Production.

5.  EXISTING POS PRESERVATION

The existing POS is the foundation of the new product.

Preserve: - Existing Backend Business Logic. - Existing Frontend. -
Existing POS Pages. - Existing Components. - Existing Sales Workflows. -
Existing Inventory Workflows. - Existing Purchase Workflows. - Existing
Customer Workflows. - Existing Supplier Workflows. - Existing Barcode
System. - Existing Reports. - Existing Printing Workflows. - Existing
operational behavior.

Do not rebuild the POS from scratch.

Do not replace the existing Angular frontend with a new frontend.

6.  HYBRID POS ARCHITECTURE

Use:

Shared POS Core + Industry Profiles + Industry Capabilities +
Industry-specific Extensions + Specialized Workflows + Tenant
Configuration.

Do not create a separate POS application for every business activity.

7.  INDUSTRY AND SUBSCRIPTION SEPARATION

Industry Capabilities and Subscription Entitlements are separate
concepts.

An industry may require a capability, but the subscription plan must
also authorize its usage.

The Tenant must be able to configure available features within the
limits of its subscription.

The Backend must enforce all restrictions.

8.  AUTHENTICATION

Primary authentication:

Phone Number + Password.

9.  MANDATORY PERSONAL PIN

Every TenantMembership must have an individual mandatory PIN.

The PIN: - Is unique to the membership context. - Does not replace
Phone + Password authentication. - Is not a standalone login
mechanism. - Is used only for an authenticated terminal session
unlock/resume flow. - Cannot be disabled or skipped. - Must be securely
hashed using PBKDF2 + Salt. - Must have independent lockout and rate
limiting.

Do not introduce an AllowPinUnlock setting that can disable the
mandatory PIN requirement.

10. SUBSCRIPTIONS

Initial plans:

-   Starter.
-   Professional.
-   Enterprise.

All plans must remain Draft / Inactive until commercial pricing and
limits are approved.

11. AI ARCHITECTURE & EXTERNAL INTEGRATION

Finzone consumes an external AI Service developed and maintained
independently by an external provider. Finzone does NOT develop, host, or
execute AI/ML models internally.

.NET owns: - Authentication. - Authorization. - Tenant Context. -
Subscription Entitlements. - Usage Quotas. - AI Integration Layer &
Orchestration. - Database Persistence. - File Sanitization & Staging. -
User Interfaces & Human Verification Workflows.

External AI Service owns: - OCR Processing (Arabic & English). -
Document Parsing. - AI Processing. - Model Inference. - Sales
Forecasting & Stockout Prediction Algorithms.

The external AI service must never connect directly to SQL Server. All
communication is strictly mediated through .NET via secure, versioned
API contracts. The integration layer must be provider-agnostic so that
the external service can be replaced without modifying Finzone core
logic.

12. PHASE GOVERNANCE

No phase may begin implementation before: - The previous phase is
completed. - Required tests are executed. - Evidence is provided. - The
completion report is reviewed. - Explicit approval is granted.

13. HYBRID WEB + WINDOWS DESKTOP ARCHITECTURE

Finzone officially supports two client experiences sharing a single POS frontend:
- Web Application: Runs in modern web browsers, connected to the central Finzone Cloud API (.NET 10 + SQL Server).
- Windows Desktop Application: Downloadable/installable Windows application (WPF host + Microsoft Edge WebView2) packaging the exact same Angular POS frontend code and visual experience, backed by a local .NET 10 runtime/service and local SQLite database.
- Single POS Codebase Invariant: Zero duplication of POS business rules or UI pages.

14. LOCAL SQLITE PERSISTENCE & CLIENT TRANSACTION DURABILITY

- SQLite is strictly a client-side offline storage engine for Windows Desktop terminals and does NOT replace SQL Server as the central cloud database.
- Enabled with Write-Ahead Logging (`PRAGMA journal_mode=WAL;`), foreign keys (`PRAGMA foreign_keys=ON;`), and full synchronous durability to guarantee that locally completed sales survive unexpected power loss, Windows reboots, or crashes.
- Stores only data required for authorized offline workflows (`LocalProducts`, `LocalSales`, `SyncQueue`, etc.).

15. DURABLE SYNCQUEUE & IDEMPOTENT CLOUD SYNCHRONIZATION

- Every offline business operation is assigned a globally unique `OperationId` (UUID v4) at creation time and enqueued into a durable local `SyncQueue` table.
- A Background Synchronization Worker dispatches queued operations in strict chronological order upon internet restoration.
- The Finzone Cloud API enforces strict idempotency via a `TenantProcessedOperations` table backed by a unique constraint on `(TenantId, OperationId)`.
- If a network interruption occurs after the Cloud commits a transaction but before the Desktop receives the HTTP response, retries return the previously committed result without creating duplicate sales invoices or duplicate inventory deductions.

16. DEVICE REGISTRATION & WINDOWS DPAPI SECURITY

- Desktop terminals must complete an initial online registration handshake via Phone + Password authentication, receiving a persistent `DeviceId` (GUID) and a cryptographically signed Device Access Token.
- Cloud maintains a `TenantDevices` registry tracking authorized terminals and revocation status.
- All local sensitive tokens and cached credentials on Windows are protected using the Windows Data Protection API (DPAPI).
- Cashier quick-unlock via the mandatory individual PIN operates offline against salted, DPAPI-protected local verification artifacts without bypassing lockout rules (5 attempts trigger 15-minute lockout).

## SECTION 5 --- HYBRID POS ARCHITECTURE

ARCHITECTURAL OBJECTIVE:

Build one POS platform that supports multiple business industries
without duplicating the Shared POS Core.

The architecture must contain five logical layers.

LAYER 1 --- SHARED POS CORE

Contains common functionality:

-   Products.
-   Categories.
-   Suppliers.
-   Customers.
-   Sales.
-   Sales Drafts.
-   Purchases.
-   Inventory.
-   Returns.
-   Payments.
-   Barcodes.
-   Reports.
-   Cashier Register.
-   Thermal Printing.

LAYER 2 --- INDUSTRY CATALOG

Defines:

-   Industry.
-   Business Type.
-   Business Subtype.
-   Parent Industry.
-   Industry Definition.
-   Industry Profile.
-   Industry Version.
-   Default Configuration.

LAYER 3 --- INDUSTRY CAPABILITIES

Defines optional or specialized functionality.

Examples:

-   product.variants
-   product.weighted
-   product.bundles
-   product.recipes
-   inventory.batches
-   inventory.expiry
-   inventory.serialized
-   inventory.unit_conversion
-   inventory.production
-   inventory.waste
-   sales.scale_integration
-   sales.modifiers
-   sales.table_management
-   sales.kitchen_orders
-   sales.delivery
-   product.warranty
-   reports.industry

These identifiers are proposed capability identifiers. Finalize the
catalog after analyzing existing code and approved requirements.

LAYER 4 --- INDUSTRY EXTENSIONS

Contains specialized business rules, domain models, services,
validations, and workflows.

Do not place industry-specific logic randomly inside Shared POS Core
services.

LAYER 5 --- INDUSTRY USER EXPERIENCE

Contains:

-   Shared Pages.
-   Shared Components.
-   Specialized Components.
-   Industry-specific forms.
-   Industry-specific workflows.
-   Industry-specific reports.
-   Industry-specific printing where required.

The existing Angular application must be retained and progressively
adapted.

## SECTION 6 --- INDUSTRY CATALOG AND REQUIRED SPECIFICATIONS

The following industries form the proposed platform-wide Industry
Catalog.

The coding agent must document each main industry and its subtypes.

Do not assume that all industries will be implemented in the first
release.

For each industry, produce a complete Industry Specification.

Every Industry Specification must include:

1.  Industry Code.
2.  Industry Name.
3.  Parent Industry.
4.  Business Subtypes.
5.  Business Description.
6.  Shared POS Modules.
7.  Required Capabilities.
8.  Product Profiles.
9.  Product Attributes.
10. Additional Entities.
11. Relationships.
12. Business Rules.
13. Purchase Workflow.
14. Sales Workflow.
15. Inventory Workflow.
16. Returns Workflow.
17. Barcode Requirements.
18. Frontend Pages.
19. Frontend Components.
20. Backend Services.
21. Commands and Queries.
22. API Endpoints.
23. Database Changes.
24. Permissions.
25. Subscription Entitlements.
26. Tenant Settings.
27. Reports.
28. Printing Requirements.
29. Hardware Integrations.
30. Validation Rules.
31. Unit Tests.
32. Integration Tests.
33. Regression Tests.
34. E2E Tests.
35. Acceptance Criteria.
36. Dependencies.
37. Risks.
38. Implementation Priority.

INDUSTRY A --- SUPERMARKET AND GROCERY

Main Industry: Food Retail.

Subtypes: - Supermarket. - Mini Market. - Grocery Store. - Convenience
Store. - Wholesale Grocery. - Frozen Food Store.

Required capabilities to evaluate:

-   Standard Products.
-   Barcode Scanning.
-   Weighted Products.
-   Units of Measurement.
-   Unit Conversion.
-   Packaged Products.
-   Product Bundles.
-   Bulk Purchases.
-   Minimum Stock Alerts.
-   Optional Expiry Tracking.
-   Promotions and Discounts.

Product profiles:

-   Standard Product.
-   Weighted Product.
-   Packaged Product.
-   Bundle Product.

Specialized workflows:

-   Barcode Checkout.
-   Weighted Product Sale.
-   Unit Selection.
-   Unit Conversion.
-   Bulk Purchase Receiving.
-   Expiry Monitoring when enabled.
-   Low Stock Monitoring.

Potential domain concepts:

-   ProductUnit.
-   UnitConversion.
-   WeightedProductConfiguration.
-   ProductBundle.
-   Promotion.

Do not create these entities until their requirements and relationships
are verified.

INDUSTRY B --- BUTCHER, POULTRY AND FISH

Main Industry: Fresh Food Retail.

Subtypes: - Butcher Shop. - Poultry Shop. - Fish Market. - Meat
Wholesale. - Frozen Meat Store. - Seafood Store.

Required capabilities to evaluate:

-   Weight-based Products.
-   Kg / Gram Units.
-   Price per Kg.
-   Weight Precision.
-   Digital Scale Integration.
-   Waste and Loss Recording.
-   Product Cuts.
-   Supplier Batch Tracking.

Specialized workflows:

-   Select Product.
-   Enter or Receive Weight.
-   Calculate Selling Price.
-   Complete Weighted Sale.
-   Record Waste when enabled.
-   Receive Products by Weight.
-   Generate Weight-based Reports.

Potential domain concepts:

-   WeightMeasurement.
-   ScaleIntegration.
-   ProductCut.
-   WasteRecord.

INDUSTRY C --- PERFUMES AND COSMETICS

Main Industry: Beauty Retail.

Subtypes: - Perfume Store. - Cosmetics Store. - Skincare Store. - Beauty
Supplies. - Personal Care Store. - Perfume Wholesale.

Required capabilities to evaluate:

-   Product Variants.
-   Product Volume.
-   Product Size.
-   Fragrance Information.
-   Manufacturer Barcode.
-   Internal Barcode.
-   Supplier References.
-   Optional Expiry Tracking.
-   Packaging Details.

Product attributes:

-   Product Name.
-   Category.
-   Supplier.
-   Brand as a product attribute when required.
-   Volume.
-   Scent.
-   Variant.
-   Purchase Price.
-   Selling Price.
-   Barcode.

Specialized workflows:

-   Create Perfume Product.
-   Create Cosmetics Product.
-   Manage Product Variants.
-   Generate Internal Barcode.
-   Receive Supplier Invoice.
-   Update Inventory.
-   Complete Sale.
-   Track Product Profitability.

Potential domain concepts:

-   ProductVariant.
-   ProductVolume.
-   FragranceProfile.
-   CosmeticProductDetails.
-   ProductExpiry.

Preserve the distinction between Manufacturer/Brand and Supplier.

Supplier remains the purchasing reference.

INDUSTRY D --- CLOTHING, SHOES AND ACCESSORIES

Main Industry: Fashion Retail.

Subtypes: - Clothing Store. - Shoes Store. - Bags Store. - Accessories
Store. - Sportswear Store. - Kids Clothing. - Fashion Wholesale.

Required capabilities:

-   Product Variants.
-   Sizes.
-   Colors.
-   Style.
-   SKU per Variant.
-   Barcode per Variant.
-   Inventory per Variant.
-   Seasonal Products.
-   Product Collections.

Specialized workflows:

-   Create Base Product.
-   Define Variant Attributes.
-   Add Sizes.
-   Add Colors.
-   Generate Variant SKU / Barcode according to approved policy.
-   Receive Purchases by Variant.
-   Sell a Specific Variant.
-   Return a Specific Variant.
-   Report Inventory by Size and Color.

Potential domain concepts:

-   ProductVariant.
-   VariantAttribute.
-   VariantValue.
-   VariantInventory.

The architecture must prevent stock quantities from being incorrectly
shared between different variants.

INDUSTRY E --- PHARMACY AND MEDICAL SUPPLIES

Main Industry: Healthcare Retail.

Subtypes: - Community Pharmacy. - Medical Supplies. - Cosmetics
Pharmacy. - Medical Equipment Store. - Pharmaceutical Wholesale.

Required capabilities:

-   Batch / Lot Tracking.
-   Expiry Dates.
-   Manufacturer.
-   Package Units.
-   Unit Conversion.
-   Batch-specific Inventory.
-   Expiry Alerts.
-   Recall Tracking.

Specialized workflows:

-   Purchase Receiving by Batch.
-   Record Expiry Date.
-   Record Batch Number.
-   Select Batch during Sale according to approved policy.
-   Expiry Monitoring.
-   Expired Product Reporting.
-   Product Recall Tracking.

Potential domain concepts:

-   ProductBatch.
-   BatchInventory.
-   ExpiryPolicy.
-   ProductRecall.
-   PackageUnit.

Regulatory requirements, prescriptions, restricted products, and
country-specific pharmacy regulations must be researched and approved
separately.

Do not assume pharmacy compliance requirements.

INDUSTRY F --- ELECTRONICS AND MOBILE

Main Industry: Technology Retail.

Subtypes: - Mobile Store. - Computer Store. - Electronics Store. - Home
Appliances. - Gaming Store. - Accessories Store. - Electronics
Wholesale.

Required capabilities:

-   Serial Number Tracking.
-   IMEI Tracking where applicable.
-   Warranty.
-   Manufacturer.
-   Device Model.
-   Individual Unit Tracking.
-   Accessories Compatibility where required.

Specialized workflows:

-   Receive Device.
-   Register Serial Number.
-   Register IMEI when applicable.
-   Record Warranty Information.
-   Sell a Specific Device.
-   Search Device by Serial Number.
-   Track Warranty Claims.
-   Generate Device Sales Reports.

Potential domain concepts:

-   SerializedProduct.
-   ProductSerialNumber.
-   Warranty.
-   WarrantyClaim.
-   DeviceModel.

INDUSTRY G --- RESTAURANTS, CAFES AND FOOD SERVICE

Main Industry: Food Service.

Subtypes: - Restaurant. - Cafe. - Coffee Shop. - Fast Food. - Bakery
Cafe. - Juice Shop. - Ice Cream Shop. - Cloud Kitchen.

Required capabilities:

-   Menu Items.
-   Modifiers.
-   Add-ons.
-   Recipes.
-   Ingredients.
-   Tables.
-   Dining Areas.
-   Kitchen Orders.
-   Order Status.
-   Dine-in.
-   Takeaway.
-   Delivery.
-   Preparation Time.

Specialized workflows:

-   Create Order.
-   Select Order Type.
-   Assign Table.
-   Add Menu Items.
-   Select Modifiers.
-   Send Order to Kitchen.
-   Update Preparation Status.
-   Complete Payment.
-   Deduct Ingredients based on approved Recipe strategy.

Potential domain concepts:

-   MenuItem.
-   Recipe.
-   RecipeIngredient.
-   ModifierGroup.
-   Order.
-   OrderItem.
-   DiningTable.
-   KitchenTicket.

Restaurant operations must not be forced into ordinary retail checkout
workflows.

Treat restaurant-specific workflows as specialized extensions.

INDUSTRY H --- BAKERY AND SWEETS

Main Industry: Bakery Retail.

Subtypes: - Bakery. - Pastry Shop. - Cake Shop. - Sweets Store. -
Chocolate Shop. - Bread Shop.

Required capabilities:

-   Piece-based Sales.
-   Weight-based Sales.
-   Production Date.
-   Freshness / Expiry Date.
-   Daily Production.
-   Recipes.
-   Ingredients.
-   Custom Orders.
-   Waste Tracking.

Specialized workflows:

-   Daily Production.
-   Product Preparation.
-   Product Receiving.
-   Piece or Weight-based Sales.
-   Pre-orders.
-   Unsold Product Tracking.
-   Waste Recording.

Potential domain concepts:

-   ProductionBatch.
-   Recipe.
-   ProductionOrder.
-   FreshnessPolicy.
-   CustomOrder.

INDUSTRY I --- FURNITURE AND HOME GOODS

Main Industry: Home and Furniture Retail.

Subtypes: - Furniture Store. - Home Appliances. - Home Decor. -
Kitchenware. - Lighting Store. - Mattress Store.

Required capabilities:

-   Dimensions.
-   Materials.
-   Colors.
-   Finishes.
-   Configurable Products.
-   Assembly Options.
-   Delivery.
-   Warranty.
-   Custom Orders.

Specialized workflows:

-   Product Configuration.
-   Custom Order.
-   Delivery Scheduling.
-   Delivery Status.
-   Assembly Service.
-   Warranty Management.

Potential domain concepts:

-   ProductDimensions.
-   ProductConfiguration.
-   DeliveryOrder.
-   AssemblyService.

INDUSTRY J --- BUILDING MATERIALS AND HARDWARE

Main Industry: Construction Retail.

Subtypes: - Hardware Store. - Building Materials. - Paint Store. -
Plumbing Supplies. - Electrical Supplies. - Tools Store.

Required capabilities:

-   Unit Conversion.
-   Bulk Quantity.
-   Length.
-   Area.
-   Volume.
-   Product Dimensions.
-   Manufacturer Specifications.
-   Supplier Price Lists.
-   Bulk Pricing.

Specialized workflows:

-   Sell by Meter.
-   Sell by Square Meter.
-   Sell by Volume.
-   Unit Conversion.
-   Bulk Purchase.
-   Quantity-based Pricing.

Potential domain concepts:

-   UnitConversion.
-   MeasurementProfile.
-   BulkPricing.
-   ProductSpecification.

INDUSTRY K --- JEWELRY AND WATCHES

Main Industry: Luxury Retail.

Subtypes: - Gold Shop. - Jewelry Store. - Silver Store. - Watches
Store. - Jewelry Accessories.

Required capabilities:

-   Weight.
-   Purity / Karat.
-   Precious Metal Type.
-   Stone Details.
-   Serial Number.
-   Certificate.
-   Making Charges.
-   Historical Price Snapshots.

Specialized workflows:

-   Record Jewelry Item.
-   Calculate Price by Weight.
-   Calculate Making Charges.
-   Register Certificate.
-   Sell Individual Item.
-   Track Returned Items.
-   Report Inventory Value.

Potential domain concepts:

-   PreciousMetalDetails.
-   Purity.
-   JewelryCertificate.
-   MakingCharge.
-   JewelryItem.

Pricing calculations and financial rules require explicit domain
specifications.

INDUSTRY L --- BOOKS AND STATIONERY

Main Industry: Books and Office Retail.

Subtypes: - Bookstore. - Stationery Store. - School Supplies. - Office
Supplies. - Printing Supplies.

Required capabilities:

-   ISBN.
-   Edition.
-   Author.
-   Publisher.
-   Academic Year.
-   School Grade.
-   Bundles.
-   Catalog Search.

Specialized workflows:

-   Search by ISBN.
-   Receive Books by Edition.
-   Manage School Sets.
-   Sell Product Bundles.
-   Inventory by Category and Edition.

Potential domain concepts:

-   BookDetails.
-   Publisher.
-   BookEdition.
-   ProductBundle.

INDUSTRY M --- GENERAL RETAIL AND OTHER

Subtypes may include:

-   Gifts Store.
-   Toys Store.
-   Pet Supplies.
-   Automotive Parts.
-   Sports Equipment.
-   General Merchandise.

These businesses must be able to start with Shared POS Core.

Additional specialized capabilities may be introduced later through
approved Industry Specifications.

Do not create arbitrary custom database structures for every new
business.

## SECTION 7 --- INDUSTRY CAPABILITY RESOLUTION

The architecture must distinguish four concepts:

1.  INDUSTRY SUPPORT

Does the selected industry support the capability?

2.  SUBSCRIPTION ENTITLEMENT

Does the Tenant's subscription plan allow the capability?

3.  TENANT CONFIGURATION

Has the Tenant enabled the capability in its settings?

4.  USER AUTHORIZATION

Does the current user have permission to use it?

Final authorization must be enforced by the Backend.

Conceptual rule:

Feature Available = Industry Supports Capability AND Subscription Allows
Feature AND Tenant Configuration Enables Feature AND User Has Permission

The frontend may hide unavailable features for user experience, but
frontend visibility is not a security boundary.

Produce a detailed design for:

-   Industry Catalog.
-   Industry Definitions.
-   Industry Hierarchy.
-   Industry Profile.
-   Capability Catalog.
-   Capability Resolution.
-   Workflow Registration.
-   Product Profiles.
-   Tenant Industry Configuration.
-   Industry Versioning.
-   Capability Compatibility.
-   Subscription Integration.

Do not assume every catalog entry must become a database Entity.

Evaluate whether each definition should be: - Static Code
Configuration. - Versioned Configuration. - Database Entity. -
Tenant-specific Configuration.

Document the rationale.

## SECTION 8 --- PRODUCT PROFILE ARCHITECTURE

The product architecture must support different product types without
forcing every product to contain every possible field.

Evaluate the following Product Profiles:

1.  Standard Product.
2.  Variant Product.
3.  Weighted Product.
4.  Packaged Product.
5.  Batch-tracked Product.
6.  Serialized Product.
7.  Recipe-based Product.
8.  Configurable Product.
9.  Precious Item.

For each profile, define:

-   Required attributes.
-   Optional attributes.
-   Validation.
-   Database representation.
-   Inventory behavior.
-   Purchase behavior.
-   Sales behavior.
-   Return behavior.
-   Barcode behavior.
-   Reporting.
-   Frontend components.
-   Backend services.
-   Tests.

Preserve the existing Product model wherever possible.

Do not introduce a massive generic Product table containing every
industry-specific field.

Do not introduce arbitrary JSON storage without a documented schema,
validation, querying, and indexing strategy.

Evaluate normalized extension tables, owned entities, and other suitable
modeling strategies.

The final design must be consistent with SQL Server and EF Core.

## SECTION 9 --- FRONTEND PRESERVATION AND TRANSFORMATION

This requirement is extremely important.

The existing Angular frontend must be retained.

The objective is not to replace it with a new POS frontend.

FIRST:

Audit the existing frontend.

Identify:

-   Existing routes.
-   Existing pages.
-   Existing components.
-   Existing layouts.
-   Existing services.
-   Existing models.
-   Existing API integrations.
-   Existing forms.
-   Existing state management.
-   Existing POS interactions.
-   Existing printing components.
-   Existing barcode components.
-   Existing authentication flow.
-   Existing reports.
-   Existing styling and design system.

SECOND:

Remove only the original customer's identity and customer-specific
customization.

Examples:

-   Original store name.
-   Original logo.
-   Fixed customer branding.
-   Customer-specific visual identity.
-   Hard-coded customer information.
-   Fixed customer-specific configuration.
-   Customer-specific defaults that must become tenant configuration.

THIRD:

Preserve the functional POS experience.

Keep existing pages, components, forms, layouts, and workflows unless a
documented technical requirement demands a change.

FOURTH:

Introduce dynamic Tenant Branding.

The frontend must load:

-   Store Name.
-   Store Logo.
-   Primary Color.
-   Accent Color.
-   Receipt Header.
-   Receipt Footer.
-   Currency.
-   Store Timezone.

FIFTH:

Introduce Industry-aware UI.

The frontend must support:

-   Shared POS pages.
-   Industry-specific components.
-   Conditional navigation based on capabilities.
-   Specialized product forms.
-   Specialized checkout panels.
-   Industry-specific reports.
-   Industry-specific settings.
-   Industry-specific workflows.

Do not duplicate the entire Sales page for each industry.

Use shared components and specialized components.

The exact Angular folder structure must be based on the existing project
audit.

A proposed logical organization is:

src/app/ core/ auth/ tenant/ subscription/ permissions/

    shared/
        components/
        layouts/
        forms/
        services/

    features/
        sales/
        products/
        inventory/
        purchases/
        customers/
        suppliers/
        returns/
        reports/

    industry/
        food-retail/
        beauty-retail/
        fashion-retail/
        healthcare-retail/
        technology-retail/
        food-service/
        home-retail/
        construction-retail/
        luxury-retail/
        books-stationery/

    platform/

This is a target logical organization, not permission to rewrite the
frontend immediately.

## SECTION 10 --- IMPLEMENTATION ROADMAP

Produce detailed implementation plans for all phases below.

Each phase must be a separate, detailed implementation document.

## PHASE 01 --- MODULAR ARCHITECTURE FOUNDATION

OBJECTIVE:

Establish the Modular Monolith structure without changing existing
business behavior.

TECHNICAL SCOPE:

1.  Audit the current Backend solution structure.
2.  Identify existing projects and dependencies.
3.  Map existing entities to their responsible modules.
4.  Identify application services and domain services.
5.  Identify infrastructure dependencies.
6.  Identify cross-module references.
7.  Identify circular dependencies.
8.  Define module ownership.
9.  Define public contracts.
10. Define inter-module communication.
11. Organize shared abstractions.
12. Introduce architecture tests.
13. Organize logging and validation behaviors.
14. Define dependency injection boundaries.
15. Preserve current application behavior.

MANDATORY MODULES:

1.  Platform.
2.  Identity & Access.
3.  Tenancy.
4.  Subscription.
5.  POS.
6.  AI.

PROPOSED POS INTERNAL ORGANIZATION:

POS/ Core/ Products/ Categories/ Suppliers/ Customers/ Sales/
SalesDrafts/ Inventory/ Purchases/ Returns/ Payments/ Barcodes/ Reports/
CashierRegister/ ThermalPrinting/

    Industry/
        Catalog/
        Profiles/
        Capabilities/
        Workflows/
        Extensions/

    Application/
    Infrastructure/
    Contracts/

The exact folder structure must be adapted to the actual repository.

INDUSTRY ARCHITECTURE REQUIREMENTS:

-   Define boundaries between Shared POS Core and Industry Extensions.
-   Define Industry Catalog ownership.
-   Define Capability Catalog ownership.
-   Define Product Profile ownership.
-   Define Industry Workflow contracts.
-   Define extension registration.
-   Prevent industry-specific business logic from spreading through
    Shared POS Core.
-   Prevent duplicate business logic.

FRONTEND SCOPE:

-   Audit existing Angular structure.
-   Map existing pages and components.
-   Define logical feature boundaries.
-   Define shared component ownership.
-   Define future Industry UI extension boundaries.
-   Do not rebuild existing pages.
-   Do not remove existing functionality.
-   Do not apply database migrations.

STRICT PHASE BOUNDARIES:

-   No Database Schema Changes.
-   No EF Core Migrations.
-   No Multi-Tenant Database Implementation.
-   No rewriting POS Business Logic.
-   No deletion of existing frontend functionality.
-   No implementation of new industry workflows.

DELIVERABLES:

-   Modular Architecture Plan.
-   Module Ownership Matrix.
-   Dependency Matrix.
-   Public Contracts Specification.
-   POS Core vs Industry Extension Specification.
-   Frontend Architecture Plan.
-   Architecture Tests Plan.
-   Build and Regression Testing Plan.

ACCEPTANCE CRITERIA:

-   No circular dependencies.
-   Architecture tests pass.
-   Build succeeds.
-   Existing POS behavior remains unchanged.
-   All module boundaries are documented.
-   Phase 02 is not started before approval.

## PHASE 02 --- MULTI-TENANCY CORE FOUNDATION

OBJECTIVE:

Create the application infrastructure responsible for identifying and
isolating the current Tenant.

CORE COMPONENTS:

1.  ITenantContext.
2.  TenantContext.
3.  TenantResolutionMiddleware.
4.  ITenantEntity.
5.  EF Core Global Query Filters.
6.  SaveChanges Interceptor.
7.  Raw SQL Tenant Isolation.
8.  Tenant-aware Storage.
9.  Tenant-aware Caching.
10. Background Job Tenant Context.

TENANT CONTEXT:

Must expose the required current Tenant information.

Evaluate:

-   TenantId.
-   TenantSlug.
-   IsResolved.
-   Resolution State.

TENANT RESOLUTION:

For authenticated requests, the authenticated JWT tenant_id is the
primary source.

Do not allow an untrusted X-Tenant-ID header to override the
authenticated Tenant.

If a supplied Tenant header conflicts with the authenticated JWT Tenant,
reject the request.

Use approved pre-authentication resolution mechanisms only for public
registration and onboarding flows.

EF CORE:

-   Apply Tenant Query Filters.
-   Combine filters correctly with Soft Delete.
-   Prevent TenantId modification.
-   Automatically assign TenantId on creation.
-   Validate relationships.
-   Prevent cross-tenant updates.

RAW SQL:

Audit every Raw SQL statement.

Global Query Filters do not automatically protect Raw SQL.

Every tenant-owned Raw SQL query must explicitly enforce TenantId.

STORAGE:

Use tenant-scoped storage paths.

Example:

storage/tenants/{tenantId}/{module}/{year}/{month}/{fileGuid}.ext

CACHING:

Use tenant-scoped cache keys.

Example:

cache:tenant:{tenantId}:products

BACKGROUND JOBS:

-   Every tenant-specific job must carry a valid Tenant Context.
-   Jobs must not execute without a resolved Tenant where one is
    required.
-   Prevent Tenant context leakage between jobs.

INDUSTRY INTEGRATION:

-   Tenant Context must remain independent of Industry Profile.
-   Industry Extensions must use the same Tenant Isolation
    infrastructure.
-   Industry-specific records must not bypass Tenant ownership.
-   Industry resolution must not allow a request to switch Tenant
    identity.

DELIVERABLES:

-   Tenant Context.
-   Tenant Middleware.
-   Tenant Entity Abstraction.
-   Global Query Filters.
-   SaveChanges Interceptor.
-   Tenant-aware Raw SQL.
-   Tenant-aware Storage.
-   Tenant-aware Caching.
-   Background Job Tenant Context.
-   Unit and Integration Tests.

ACCEPTANCE CRITERIA:

-   Tenant Context propagation works.
-   Tenant spoofing is rejected.
-   Cross-Tenant reads and writes are rejected.
-   Raw SQL isolation is verified.
-   Storage and cache isolation are verified.
-   SQL Server transaction and locking tests are executed where
    required.

## PHASE 03 --- DATABASE MIGRATION AND TENANT ISOLATION

OBJECTIVE:

Transform the existing single-tenant database into:

Shared Database + Shared Schema + TenantId.

This is the first phase authorized to introduce actual database schema
changes.

SCOPE:

1.  Audit all existing tables.
2.  Classify Global Tables and Tenant-owned Tables.
3.  Identify all operational records.
4.  Identify ownership relationships.
5.  Identify unique constraints.
6.  Identify existing indexes.
7.  Identify historical records.
8.  Design migration sequence.
9.  Design rollback strategy.
10. Verify data integrity.

TENANTID:

Add TenantId to all approved tenant-owned operational tables.

Do not blindly add TenantId to every table.

Document the ownership decision for every table.

INDEXES:

Review all unique indexes.

Convert uniqueness rules where appropriate into tenant-scoped composite
indexes.

Examples to evaluate:

-   Categories.
-   Suppliers.
-   Customers.
-   Invoices.
-   Barcodes.
-   Products.
-   Other tenant-specific identifiers.

BARCODES:

Evaluate tenant-scoped barcode reservation keys.

The approved internal barcode policy must remain intact.

COUNTERS:

Design:

-   TenantInvoiceCounters.
-   TenantBarcodeCounters.

The counters must be atomic and safe under concurrent requests.

FOREIGN KEYS:

Introduce composite relationships where required to prevent
relationships between different Tenants.

MIGRATION:

-   Create EF Core Migrations.
-   Review generated SQL.
-   Execute on an appropriate SQL Server test database.
-   Validate indexes.
-   Validate Foreign Keys.
-   Validate unique constraints.
-   Validate orphaned records.
-   Validate existing data consistency.
-   Validate sequence high-water marks.

BACKUP:

Before migration:

-   Create a verified backup.
-   Define maintenance window.
-   Prepare rollback strategy.
-   Prepare restore procedure.
-   Record migration evidence.

LEGACY DATA RULES:

-   Do not automatically create a Tenant for the old customer.
-   Do not automatically move Younes data into Production.
-   Do not claim data safety without actual migration and restoration
    tests.

INDUSTRY DATA MODEL:

Prepare database architecture for approved Industry Extensions.

Potential models may include:

-   ProductVariant.
-   ProductBatch.
-   ProductSerialNumber.
-   ProductUnit.
-   Recipe.
-   ProductConfiguration.
-   Industry Profile data.

However:

Do not create every possible industry table at this stage.

Only create schema components approved in the Database Architecture Plan
and required by the agreed implementation scope.

All tenant-owned industry records must follow Tenant Isolation.

DELIVERABLES:

-   Database Ownership Matrix.
-   Updated ERD.
-   EF Core Migrations.
-   Updated Database Schema.
-   TenantId Columns.
-   Composite Indexes.
-   Composite Foreign Keys.
-   Tenant Counters.
-   Migration Report.
-   Backup / Restore Evidence.
-   Data Integrity Report.

ACCEPTANCE CRITERIA:

-   All migrations succeed.
-   No unintended orphaned records.
-   All required relationships remain valid.
-   Tenant isolation tests pass on SQL Server.
-   Backup and restoration are verified.
-   No unintended legacy data migration.

## PHASE 04 --- IDENTITY AND AUTHORIZATION

OBJECTIVE:

Build a centralized identity system that allows one user to join
multiple independent stores with different permissions.

CORE ENTITIES:

AppUser:

-   Id.
-   PhoneNumber.
-   PasswordHash.
-   FullName.
-   IsActive.
-   SecurityStamp.

TenantMembership:

-   Id.
-   TenantId.
-   UserId.
-   Role.
-   PinHash.
-   FailedPinAttempts.
-   LockoutEndUtc.
-   IsActive.

Other required authentication entities must be identified from the
existing implementation.

AUTHENTICATION:

Primary login:

Phone Number + Password.

JWT must include the authenticated Tenant context.

ROLES:

-   PlatformSuperAdmin.
-   TenantOwner.
-   StoreManager.
-   Cashier.
-   StockClerk.

Define a detailed permission matrix.

TENANT MEMBERSHIP:

A user may belong to multiple Tenants.

The same user may have different roles and individual PINs in different
memberships.

TENANT SWITCHING:

Implement a secure tenant switching workflow.

Validate the requested membership.

Issue new tenant-scoped tokens.

Revoke or rotate previous session credentials according to the approved
security design.

MANDATORY PERSONAL PIN:

Every TenantMembership must have an individual PIN.

PIN security requirements:

-   PBKDF2 + Salt.
-   Independent lockout.
-   Five failed attempts followed by a 15-minute lockout, subject to
    security verification.
-   Rate Limiting.
-   Audit Logging.
-   Secure PIN verification.
-   No plaintext PIN storage.
-   No PIN standalone authentication.
-   No synthetic users.
-   No bypass.
-   No optional configuration.

INDUSTRY PERMISSIONS:

Evaluate specialized permissions, such as:

-   inventory.manage_batches
-   inventory.manage_expiry
-   inventory.manage_serials
-   products.manage_variants
-   sales.manage_tables
-   sales.manage_kitchen_orders
-   reports.view_industry_reports

Only introduce permissions needed by approved capabilities.

The authorization system must verify both feature availability and user
permission.

PLATFORM SECURITY:

PlatformSuperAdmin permissions must be separate from Tenant
administration permissions.

DELIVERABLES:

-   AppUser.
-   TenantMembership.
-   Authentication Services.
-   Authorization Policies.
-   JWT Service.
-   Refresh Token Rotation.
-   PIN Unlock Service.
-   Tenant Switching APIs.
-   Permission Matrix.
-   Security Tests.

ACCEPTANCE CRITERIA:

-   Phone + Password authentication succeeds.
-   Membership creation succeeds.
-   Mandatory PIN cannot be bypassed.
-   PIN standalone login is rejected.
-   Tenant switching works securely.
-   Cross-Tenant permissions are never shared.
-   Lockout and Rate Limiting work.
-   Industry permissions are enforced correctly.

## PHASE 05 --- SUBSCRIPTION AND ENTITLEMENTS

OBJECTIVE:

Create the subscription system that controls platform features, quotas,
and usage limits.

ENTITIES:

-   SubscriptionPlan.
-   TenantSubscription.
-   PlanFeature.
-   TenantUsageRecord.
-   BillingInvoice.

INITIAL PLANS:

-   Starter.
-   Professional.
-   Enterprise.

All plans must remain Draft / Inactive until commercial approval.

FEATURE ENTITLEMENTS:

Examples:

-   pos.basic
-   pos.credit_sales
-   reports.profit_loss
-   ai.invoice_ocr
-   ai.forecasting
-   product.variants
-   inventory.batches
-   inventory.expiry
-   inventory.serialized
-   sales.table_management
-   sales.kitchen_orders

These are proposed examples and must be reconciled with the final
Capability Catalog.

IMPORTANT DISTINCTION:

Industry Capability != Subscription Entitlement.

A Clothing Store may require product.variants.

A Pharmacy may require inventory.batches and inventory.expiry.

A Restaurant may require sales.table_management and
sales.kitchen_orders.

But the Tenant must also have an authorized subscription plan.

CAPABILITY RESOLUTION:

Design a central entitlement pipeline.

Validate:

1.  Industry supports the capability.
2.  Subscription allows the feature.
3.  Tenant configuration enables the feature.
4.  Current user has permission.
5.  Usage quota has not been exceeded.

USAGE LIMITS:

Examples:

-   Maximum Active Products.
-   Maximum Users.
-   Maximum Monthly AI Scans.
-   Other approved quotas.

Implement atomic usage counters to prevent race conditions.

SUBSCRIPTION LIFECYCLE:

-   Draft.
-   Active.
-   Trial.
-   PastDue.
-   Suspended.
-   Cancelled.

The final state model must be documented and reconciled with the
original subscription approval rules.

PAYMENT GATEWAY:

Create an abstraction for future payment providers.

Do not couple business logic to a specific provider.

DELIVERABLES:

-   Subscription Module.
-   Plan Management.
-   Tenant Subscription Management.
-   Feature Entitlement Pipeline.
-   Usage Counters.
-   Subscription State Machine.
-   Payment Gateway Abstraction.
-   Industry Capability Integration.
-   Tests.

ACCEPTANCE CRITERIA:

-   Unauthorized features return HTTP 403.
-   Quota violations return HTTP 429.
-   Usage is isolated per Tenant.
-   Concurrent usage updates are safe.
-   Unapproved plans remain inactive.
-   Industry Capabilities cannot bypass Subscription Entitlements.

## PHASE 06 --- REGISTRATION AND ONBOARDING

OBJECTIVE:

Allow any business owner to register, create a Tenant, choose a business
activity, configure the store, and initialize its POS environment.

REGISTRATION WORKFLOW:

STEP 1: Display Registration Page.

STEP 2: Collect personal information:

-   Full Name.
-   Phone Number.
-   Password.

STEP 3: Verify Phone Number using the approved verification mechanism.

STEP 4: Select the platform service.

Initially:

-   POS.

The architecture may support additional services in the future, but do
not implement unrelated services without approval.

STEP 5: Select Industry.

STEP 6: Select Business Type.

STEP 7: Select Business Subtype.

Examples:

Food Retail: - Supermarket. - Grocery. - Butcher. - Poultry. - Fish
Market.

Beauty Retail: - Perfume Store. - Cosmetics Store. - Skincare Store.

Fashion Retail: - Clothing. - Shoes. - Accessories.

Healthcare Retail: - Pharmacy. - Medical Supplies.

Technology Retail: - Mobile. - Electronics. - Computers.

Food Service: - Restaurant. - Cafe. - Fast Food.

Continue supporting the other approved Industry Catalog entries.

STEP 8: Resolve Industry Capabilities.

Display relevant information about the features associated with the
selected activity.

Do not enable features outside the subscription.

STEP 9: Select Subscription Plan.

STEP 10: Collect Store Information:

-   Store Name.
-   Store Contact Information.
-   Store Address where required.
-   Store Logo.
-   Currency.
-   Timezone.
-   Other approved Store Settings.

STEP 11: Set Mandatory Personal PIN.

STEP 12: Create Tenant.

STEP 13: Create AppUser or link the existing AppUser according to the
identity design.

STEP 14: Create TenantMembership with TenantOwner role.

STEP 15: Create Industry Profile.

STEP 16: Initialize approved Industry Configuration.

STEP 17: Initialize subscription and usage counters.

STEP 18: Initialize tenant settings and branding.

STEP 19: Issue tenant-scoped tokens.

STEP 20: Redirect to the new store dashboard.

TRANSACTIONAL PROVISIONING:

The entire provisioning operation must be transactional.

If any required step fails, do not leave partial Tenant, Membership,
Subscription, or Industry Profile records.

INDUSTRY INITIALIZATION:

Do not create every industry's data structure for every Tenant.

Initialize only the approved profile and required configuration.

Do not populate a new store with fixed data from the old customer.

DELIVERABLES:

Backend: - Registration APIs. - Tenant Provisioning Service. - Industry
Selection Service. - Industry Profile Provisioning. - Owner Account
Provisioning. - Initial Membership. - Initial Subscription. - Initial
PIN. - Initial Tenant Configuration.

Frontend: - Registration Page. - Owner Profile Form. - Store Information
Form. - Industry Selection. - Business Type Selection. - Business
Subtype Selection. - Plan Selection. - Mandatory PIN Setup. - Store
Branding Setup. - Registration Success Screen.

ACCEPTANCE CRITERIA:

-   A new Tenant can register successfully.
-   Industry hierarchy is stored correctly.
-   Industry Profile is initialized.
-   Owner Membership is created.
-   Mandatory PIN is configured.
-   No partial provisioning occurs after failure.
-   No Tenant can access another Tenant's data.
-   The onboarding process does not copy legacy customer data.

## PHASE 07 --- STORE BRANDING AND SETTINGS

OBJECTIVE:

Allow every Tenant to have an independent visual identity and
operational configuration.

ENTITIES:

-   TenantBranding.
-   TenantSetting.

BRANDING FIELDS:

-   Store Name.
-   Logo URL.
-   Primary Color.
-   Accent Color.
-   Receipt Header.
-   Receipt Footer.
-   Currency.

STORE SETTINGS:

-   Timezone.
-   Auto-Lock Duration.
-   Store Preferences.
-   Receipt Settings.
-   Operational Settings.

FRONTEND:

Create or adapt:

-   Branding Management Page.
-   Store Settings Page.
-   TenantStateService.
-   Dynamic Theme.
-   Dynamic Store Logo.
-   Dynamic Store Name.
-   Dynamic Currency.
-   Dynamic Timezone.

THERMAL PRINTING:

Modify the existing ThermalPrinterService to use the current Tenant
Branding.

Support the existing 80mm thermal receipt requirements.

INDUSTRY SETTINGS:

Allow specialized settings where needed.

Examples:

Supermarket: - Default Product Unit. - Weighted Product Preferences.

Butcher: - Weight Precision. - Scale Integration Settings.

Clothing: - Default Variant Selection. - Size Configuration.

Pharmacy: - Expiry Alert Threshold.

Restaurant: - Order Types. - Table Configuration.

Electronics: - Default Warranty Configuration.

Jewelry: - Approved Pricing Defaults.

Do not put every industry setting into an unstructured global
configuration.

Define validation and ownership for every setting.

MANDATORY PIN:

No Store Setting may disable or bypass Mandatory Personal PIN.

DELIVERABLES:

-   Tenant Branding APIs.
-   Tenant Settings APIs.
-   Angular TenantStateService.
-   Dynamic UI Branding.
-   Dynamic Thermal Printing.
-   Industry Settings.
-   Tenant Isolation Tests.

ACCEPTANCE CRITERIA:

-   Every Tenant has its own branding.
-   Branding changes do not affect another Tenant.
-   Receipts use the current Tenant identity.
-   Tenant State updates when switching stores.
-   Industry Settings are isolated.
-   Mandatory PIN remains enforced.

## PHASE 08 --- EXISTING POS INTEGRATION AND INDUSTRY WORKFLOWS

OBJECTIVE:

Integrate the existing POS system with Multi-Tenancy while preserving
100% of approved existing POS business rules.

This is one of the most critical phases.

PART A --- EXISTING POS PRESERVATION

Preserve and integrate:

1.  Sales.
2.  Sales Drafts.
3.  Products.
4.  Inventory.
5.  Purchases.
6.  Customers.
7.  Suppliers.
8.  Categories.
9.  Barcodes.
10. Reports.
11. Returns.
12. Cashier Register.
13. Thermal Printing.

PART B --- TENANT-AWARE POS

Audit every existing POS service, query, command, endpoint, repository,
and frontend API call.

Ensure every operational workflow uses the authenticated Tenant Context.

Do not trust TenantId from the frontend.

PART C --- MANDATORY POS BUSINESS RULES

The following rules must remain unchanged.

RULE 1 --- SALES

All Sales belong to the current Tenant.

Draft Sales must not: - Deduct Inventory. - Record Payments.

Completed Sales must deduct the full sold quantity.

Negative inventory is allowed as a result of completed sales.

Do not reject a completed sale solely because available inventory is
insufficient.

RULE 2 --- SALES DRAFTS

Support:

-   Create.
-   Save.
-   Reopen.
-   Continue.
-   Edit.
-   Delete.
-   Cancel.

Draft operations must respect user permissions.

Drafts do not deduct stock or record payments.

RULE 3 --- INVENTORY

Do not create InventoryItem when a Product is created.

Create InventoryItem on the first confirmed Purchase Receiving.

Subsequent confirmed purchases increase stock.

Completed Sales decrease stock by the full sold quantity.

Sales may result in negative stock.

All inventory records and operations must be tenant-isolated.

RULE 4 --- PURCHASES

Purchase Invoice Number must be globally unique across the entire
system, regardless of Supplier or Tenant.

Confirm the exact database strategy for enforcing this rule.

Confirmed Purchase Receiving increases stock.

Cancellation of a received purchase invoice must reverse its stock
additions.

Cancellation must be rejected if reversing the received quantities would
make any affected product's inventory negative.

Only Admin users may edit or cancel received purchase invoices.

Cashiers and unauthorized roles must not perform these actions.

RULE 5 --- CUSTOMERS

Customer OutstandingBalance is independent and manually managed.

Sales invoices and their payments must not automatically increase or
decrease OutstandingBalance.

Preserve the existing customer balance behavior.

RULE 6 --- HISTORICAL COST

Freeze historical purchase cost when completing a sale.

Changing a product's current purchase cost must not modify old invoices
or historical profit calculations.

RULE 7 --- RETURNS

Support Partial Returns and Full Returns.

Preserve the existing refund calculation logic.

Settle customer credit/debt first before cash refund according to the
existing approved rules.

Do not invent a new refund strategy.

RULE 8 --- BARCODE ARCHITECTURE

Internal Barcode: - Code 128. - Sequential numeric allocation. - Starts
at 100001 per Tenant. - Atomic allocation. - Unique within the Tenant. -
Reservation is permanent within the same Tenant. - Never reassign a
reserved number to another product. - The same internal number may exist
in different Tenants.

Manufacturer Barcode: - Separate from Internal Barcode. - Unique within
the appropriate Tenant catalog according to approved rules. - Must not
be confused with the internal sequence.

Barcode Label: - Store / Supplier Reference according to approved
design. - Product Name. - Selling Price. - Barcode Image. - Barcode
Number.

Do not display Purchase Price as the customer-facing selling label
price.

RULE 9 --- REPORTS

All reports must be Tenant-scoped.

Examples:

-   Sales Reports.
-   Inventory Reports.
-   Purchase Reports.
-   Customer Reports.
-   Profit and Loss.
-   Daily Summaries.

RULE 10 --- FRONTEND PRESERVATION

Preserve existing cashier workflows.

Do not redesign the entire POS interface without a documented
requirement.

Remove old customer branding and replace it with dynamic Tenant
Branding.

PART D --- INDUSTRY ARCHITECTURE IMPLEMENTATION

Implement the approved Hybrid POS Architecture.

Required concepts:

-   Industry Catalog.
-   Industry Profile.
-   Business Type.
-   Business Subtype.
-   Capability Catalog.
-   Capability Resolution.
-   Product Profiles.
-   Industry Workflow Registry.
-   Industry Extensions.
-   Industry-specific Validation.
-   Industry-specific Reporting.

Do not introduce all industry logic into Shared POS Core.

Do not create a separate POS codebase for each activity.

PART E --- INDUSTRY IMPLEMENTATION GROUPS

Create separate detailed implementation plans for each group.

GROUP 1 --- GENERIC RETAIL FOUNDATION

Support standard retail operations.

Evaluate: - Standard Products. - Barcode. - Units. - Basic Variants. -
Product Bundles. - Standard Inventory.

GROUP 2 --- BEAUTY RETAIL

Activities: - Perfumes. - Cosmetics. - Skincare. - Personal Care.

Evaluate: - Product Volume. - Fragrance. - Product Variants. - Supplier
References. - Optional Expiry. - Internal Barcode.

GROUP 3 --- SUPERMARKET AND GROCERY

Evaluate: - Weighted Products. - Unit Conversion. - Packaged Products. -
Bulk Purchase. - Expiry. - Promotions.

GROUP 4 --- FASHION RETAIL

Evaluate: - Sizes. - Colors. - Product Variants. - SKU per Variant. -
Barcode per Variant. - Inventory per Variant.

GROUP 5 --- FRESH FOOD

Activities: - Butcher. - Poultry. - Fish.

Evaluate: - Weight. - Kg / Gram. - Digital Scale. - Waste. - Product
Cuts.

GROUP 6 --- HEALTHCARE RETAIL

Activities: - Pharmacy. - Medical Supplies.

Evaluate: - Batches. - Expiry. - Recall. - Package Units. - Regulatory
Requirements.

GROUP 7 --- TECHNOLOGY RETAIL

Activities: - Electronics. - Mobile. - Computers.

Evaluate: - Serial Numbers. - IMEI. - Warranty. - Device Models.

GROUP 8 --- FOOD SERVICE

Activities: - Restaurant. - Cafe. - Fast Food. - Bakery.

Evaluate: - Orders. - Tables. - Menu. - Modifiers. - Kitchen. -
Recipes. - Ingredients. - Delivery.

GROUP 9 --- SPECIALIZED RETAIL

Activities: - Furniture. - Building Materials. - Jewelry. - Books. -
Stationery. - Other Retail.

Evaluate the relevant specialized data and workflows.

IMPORTANT:

The Industry Catalog is broader than the first release.

Do not implement all industry groups in one large uncontrolled change.

For each group, produce a separate scope, dependencies, data model, API
plan, UI plan, tests, and acceptance criteria.

PART F --- PRODUCT PROFILE IMPLEMENTATION

For every approved Product Profile, document:

-   Required Fields.
-   Optional Fields.
-   Entities.
-   Relationships.
-   Inventory Behavior.
-   Purchase Behavior.
-   Sales Behavior.
-   Returns Behavior.
-   Barcode Behavior.
-   Frontend.
-   Backend.
-   APIs.
-   Reports.
-   Tests.

PART G --- INDUSTRY WORKFLOW IMPLEMENTATION

Every workflow must have a complete sequence.

Example:

Clothing Purchase Receiving:

1.  Select Supplier.
2.  Create or Select Product.
3.  Select Product Variants.
4.  Enter Quantity per Variant.
5.  Enter Purchase Cost.
6.  Validate.
7.  Confirm Receiving.
8.  Update Variant Inventory.
9.  Record Historical Purchase Information.
10. Generate Required Audit Records.

Example:

Butcher Weighted Sale:

1.  Select Product.
2.  Enter Weight or Read Scale.
3.  Validate Measurement.
4.  Calculate Price.
5.  Add Item to Sale.
6.  Complete Sale.
7.  Deduct Full Quantity.
8.  Preserve Historical Cost Rules.

Example:

Pharmacy Purchase Receiving:

1.  Select Supplier.
2.  Select Product.
3.  Enter Batch Number.
4.  Enter Expiry Date.
5.  Enter Quantity.
6.  Validate Batch Data.
7.  Confirm Receiving.
8.  Update Batch Inventory.
9.  Record Expiry Information.

Example:

Restaurant Order:

1.  Create Order.
2.  Select Order Type.
3.  Assign Table when applicable.
4.  Add Menu Items.
5.  Select Modifiers.
6.  Submit Kitchen Ticket.
7.  Update Preparation Status.
8.  Complete Payment.
9.  Apply approved Ingredient Deduction Rules.

These examples are conceptual and must be reconciled with approved
business requirements before implementation.

PART H --- FRONTEND INDUSTRY INTEGRATION

Preserve the current frontend.

Introduce only the necessary:

-   Specialized Product Forms.
-   Variant Selectors.
-   Weight Inputs.
-   Batch Selectors.
-   Serial Number Inputs.
-   Restaurant Order Components.
-   Industry Settings.
-   Industry Reports.
-   Specialized Workflows.

Shared POS pages must remain shared wherever possible.

PART I --- TESTING

Required tests:

-   POS Regression Suite.
-   Tenant Isolation.
-   Negative Stock Sales.
-   Draft Non-Deduction.
-   Purchase Cancellation Safeguards.
-   Customer Balance Decoupling.
-   Historical Cost Freezing.
-   Barcode Reservation.
-   Barcode Isolation.
-   Partial Returns.
-   Full Returns.
-   Industry Capability Enforcement.
-   Industry Product Profiles.
-   Industry Workflow Tests.
-   Cross-Industry Regression.
-   Angular E2E.
-   Playwright POS Workflows.

DELIVERABLES:

-   Tenant-aware POS Services.
-   Updated POS APIs.
-   Updated Angular POS Integration.
-   Industry Catalog Integration.
-   Capability Resolution.
-   Product Profile Architecture.
-   Approved Industry Extensions.
-   Industry Workflow Implementations.
-   Industry-specific Reports.
-   Barcode Isolation.
-   Inventory Isolation.
-   POS Regression Tests.
-   Playwright E2E Tests.
-   Industry Certification Reports.

ACCEPTANCE CRITERIA:

-   Existing POS Business Logic preserved.
-   All mandatory POS rules pass.
-   Negative stock sales work.
-   Drafts do not deduct stock.
-   Purchase cancellation safeguards work.
-   Customer OutstandingBalance remains independent.
-   Historical Cost remains frozen.
-   Barcode reservations remain safe.
-   Cross-Tenant Data Leakage is impossible.
-   All implemented Industry Workflows pass.
-   Existing cashier experience remains functional.

## PHASE 09 --- AI INTEGRATION INFRASTRUCTURE

OBJECTIVE:

Prepare the AI Integration Infrastructure inside the Finzone platform to
securely, flexibly, and reliably consume an external AI service
developed independently by an external team.

.NET AI INTEGRATION MODULE:

Responsibilities:

-   AI Module inside the Modular Monolith (`Modules/AI`).
-   Define `IAiModule` and `IAiOrchestrationService`.
-   Handle AI requests from POS and Purchase features.
-   Bind all requests to authenticated `TenantContext`.
-   Validate user permissions and roles.
-   Validate Subscription Entitlements (`ai.invoice_ocr`, `ai.forecasting`).
-   Enforce atomic monthly Usage Quotas (`TenantUsageRecords`).
-   Persist AI operation logs and results in SQL Server.

EXTERNAL AI SERVICE COMMUNICATION:

-   Configure resilient `HttpClient` for external service communication.
-   Configurable Base URL via `appsettings.json` / environment variables.
-   API Authentication via configurable API Key or Secret Header
    (`X-API-Key` or `X-Finzone-Internal-Key`).
-   Versioned Request/Response contracts and independent DTOs (`Contracts/AI/`).
-   Correlation IDs (`X-Correlation-ID`) for distributed tracing and request tracking.
-   Response validation and HTTP error code mapping (4xx, 5xx, timeouts).
-   Polly resilience policies: configurable retries with exponential backoff and
    circuit breaker.
-   Provider-agnostic design: ability to swap the external AI provider
    without modifying Finzone core logic or backend architecture.

FILE HANDLING & SECURITY:

-   Receive user document uploads in .NET.
-   Multi-layer validation: File extension, MIME type, and Magic Bytes
    (PDF, PNG, JPEG).
-   Enforce strict file size limits (maximum 10 MB).
-   Secure file staging in tenant-scoped storage paths
    (`storage/tenants/{tenantId}/ai-staging/{fileGuid}.ext`).
-   Secure file streaming / multipart dispatch to external service.
-   Strict tenant data isolation: zero file or tenant data leakage to
    unauthorized users or third parties.

USAGE MANAGEMENT & LOGGING:

-   Entity: `AiOperationLog` in SQL Server.
-   Record `TenantId`, `UserId`, `OperationType`, `Status`,
    `ExecutionDurationMs`, `ErrorMessage`, and `CreatedAtUtc`.
-   Monitor quota consumption and prevent exceeding subscription limits.
-   Persist required external response payloads safely in Finzone's database.

EXTERNAL SERVICE HANDOVER DOCUMENTATION (INTEGRATION CONTRACT):

Prepare complete handover specification for the external AI development team:

-   API Base URL: Configurable (`[Pending External Provider Agreement]`).
-   Authentication Method: Header-based API Key or Secret Token
    (`[Pending External Provider Agreement]`).
-   Required API Endpoints:
    -   `GET /health` (Service health check).
    -   `POST /api/v1/ocr/process` (Supplier invoice OCR processing).
    -   `POST /api/v1/forecast/sales` (Sales demand forecasting).
    -   `POST /api/v1/forecast/stockout` (Stockout velocity prediction).
-   Request / Response Contracts: Versioned JSON schemas and DTOs.
-   Supported File Types: `application/pdf`, `image/png`, `image/jpeg`.
-   Maximum File Size: 10 MB.
-   Error Response Format: Standardized JSON (`code`, `message`, `details`).
-   Timeout Expectations: OCR target under 4 seconds; forecasting under 5 seconds
    (`[Pending External Provider Agreement]`).
-   Health Check Contract: Standard JSON response indicating service availability.
-   API Versioning: Explicit URL versioning (`/v1/`).
-   Required Environment Variables and Secrets: `AI_SERVICE_BASE_URL`,
    `AI_SERVICE_API_KEY`, `AI_SERVICE_TIMEOUT_SECONDS`.
-   All unagreed specifications explicitly labeled as `[Pending External Provider Agreement]`.

DATABASE ISOLATION:

The external AI service must never have:

-   SQL Server Connection String.
-   SQL Credentials.
-   Direct SQL Access.
-   Direct Tenant Resolution.
-   Direct Database Persistence.

All data must pass strictly through the .NET AI Module.

STRICT PHASE 09 BOUNDARIES:

Prohibited work:
-   NO Python project creation.
-   NO `AI-Service/` directory creation.
-   NO FastAPI application authoring.
-   NO Python dependencies installation or management.
-   NO OCR engine development.
-   NO AI / ML model authoring, training, or fine-tuning.
-   NO forecasting algorithm development.

Phase 09 prepares the integration infrastructure inside Finzone, not the external service.

DELIVERABLES:

-   .NET AI Integration Module.
-   `IAiModule` and `IAiOrchestrationService`.
-   Resilient HTTP Communication Client with Polly policies.
-   File Security & Magic-Byte Validator.
-   `AiOperationLog` Entity & EF Core Mapping.
-   External Service Handover Specification Document.
-   Integration Tests (Mocked External Service).

ACCEPTANCE CRITERIA:

-   .NET AI module compiles cleanly within Modular Monolith.
-   External service endpoint is fully configurable without code changes.
-   Authentication header is attached securely to all external requests.
-   File validation blocks invalid magic bytes and oversized files.
-   Entitlements and usage quotas are enforced prior to dispatching.
-   Resilience policies (retries, timeouts, circuit breaker) function correctly.
-   External service handover documentation is complete with pending items noted.

## PHASE 10 --- AI FEATURES INTEGRATION AND CONSUMPTION

OBJECTIVE:

Integrate and consume artificial intelligence features within the Finzone user
experience by consuming the external AI service via the Phase 09 infrastructure.

FEATURE 1 --- SUPPLIER INVOICE OCR

Finzone Responsibility:
-   Receive supplier invoice file from authorized user.
-   Validate permissions, subscription entitlement, and monthly quota.
-   Sanitize and stage file.
-   Dispatch file to External AI Service via `IAiOrchestrationService`.
-   Receive extracted JSON payload and validate response structure.
-   Save extracted data as a Draft Proposal in `AiExtractedInvoices`.
-   Display original document and extracted fields side-by-side in UI.
-   Display confidence scores if provided by the external service.
-   Allow user to review, edit, and correct all fields.
-   Create official `PurchaseInvoice` (in `Draft` status) upon user confirmation only.

External Service Responsibility:
-   Document layout analysis.
-   Bilingual OCR processing (Arabic and English).
-   Extract: Supplier Name, Tax Number, Invoice Number, Invoice Date,
    Line Items (Product Name, Quantity, Unit Price, Line Total), and Totals.
-   Return results matching the agreed API contract.

FEATURE 2 --- SALES FORECASTING

Finzone Responsibility:
-   Prepare tenant-scoped historical sales data (only permitted attributes).
-   Dispatch forecasting request to External AI Service.
-   Receive and validate forecast response.
-   Store and present demand forecasts in reports UI.
-   Enforce tenant isolation, subscription entitlements, and quotas.

External Service Responsibility:
-   Analyze sales time series.
-   Execute demand forecasting algorithms.
-   Return projected demand per product.

FEATURE 3 --- STOCKOUT PREDICTION

Finzone Responsibility:
-   Prepare inventory balances and sales velocity data.
-   Dispatch stockout analysis request.
-   Receive and present stockout risk recommendations in inventory UI.

External Service Responsibility:
-   Analyze stock movement and sales trends.
-   Calculate estimated days until stockout per product.
-   Return prioritized replenishment warnings.

FEATURE 4 --- INDUSTRY-AWARE AI WORKFLOWS

Evaluate specialized AI integration:
-   Supermarket: Bulk invoice multi-item extraction & demand forecasting.
-   Butcher: Demand forecasting by meat cuts.
-   Clothing: Demand forecasting by variant (size and color).
-   Pharmacy: Expiry date and batch number OCR extraction.
-   Electronics: Device sales forecasting.
-   Restaurant: Menu item demand forecasting.
-   Bakery: Daily production volume forecasting.
-   Perfumes: Fragrance and bottle size demand analysis.

Finzone prepares domain-specific data payloads; external service executes
inference models.

FEATURE 5 --- AI USAGE QUOTAS

Every AI operation must enforce:
-   Tenant Entitlements (`ai.invoice_ocr`, `ai.forecasting`).
-   Monthly Quotas.
-   Usage Counters in `TenantUsageRecords`.
-   Detailed logging in `AiOperationLogs`.
-   Error tracking and reporting.

FEATURE 6 --- FRONTEND REVIEW INTERFACE

Display:
-   Original Document Viewer (zoom, pan, multi-page).
-   Extracted Data in editable form.
-   Confidence Scores (if provided by external service).
-   Supplier Information matching.
-   Invoice Number and Date.
-   Product line items (SKU, Name, Quantity, Price, Total).
-   Interactive correction and validation.
-   Explicit "Confirm and Create Purchase Invoice" action.

MANDATORY HUMAN VERIFICATION INVARIANT:

OCR results must NEVER create a confirmed Purchase Invoice directly, and must
NEVER directly modify inventory balances. User inspection and confirmation is
strictly mandatory. Confirmation creates a Purchase Invoice in Draft status;
receiving into inventory occurs strictly through the approved purchase workflow.

STRICT PHASE 10 BOUNDARIES:

Prohibited work:
-   NO internal OCR engine implementation inside Finzone.
-   NO Docling or PaddleOCR packages integrated into Finzone.
-   NO training, fine-tuning, or executing AI/ML models inside .NET.
-   NO forecasting or stockout prediction algorithms implemented in .NET.
-   NO Python AI service authoring.

All AI processing is strictly consumed from the external AI service.

DELIVERABLES:

-   Supplier Invoice OCR Integration.
-   External OCR Response Parser & Validator.
-   Human Review Interface (Angular).
-   Sales Forecasting Integration.
-   Stockout Prediction Integration.
-   AI Logs & Quota Decrement Pipeline.
-   Integration Tests (using Mock External AI Service).

ACCEPTANCE CRITERIA:

-   Bilingual OCR results from external service are parsed and validated.
-   Human review workflow is strictly mandatory: zero automated receiving.
-   Users can review and correct extracted fields before confirming.
-   Confirmed OCR drafts create standard `Draft` purchase invoices.
-   External forecasting and stockout responses are rendered in tenant UI.
-   Monthly quotas are enforced and decremented accurately.
-   Integration tests verify error handling when external service is unavailable.

## PHASE 11 --- SAAS PLATFORM ADMINISTRATION

OBJECTIVE:

Create the central administration dashboard for the platform owner.

PLATFORM MODULE:

1.  Tenant Management.
2.  Subscription Management.
3.  Platform Dashboard.
4.  Global Audit Logs.
5.  Telemetry.
6.  Authorization Separation.

TENANT MANAGEMENT:

-   View Tenants.
-   View Tenant Details.
-   Track Tenant Status.
-   Activate Tenants.
-   Suspend Tenants.
-   Monitor Subscriptions.

SUBSCRIPTION MANAGEMENT:

-   Create Plans.
-   Edit Plans.
-   Configure Prices.
-   Configure Quotas.
-   Enable Features.
-   Disable Features.
-   Monitor Expired Subscriptions.
-   Monitor PastDue Subscriptions.

PLATFORM DASHBOARD:

Display:

-   Total Tenants.
-   Active Tenants.
-   Suspended Tenants.
-   Subscription Statistics.
-   Usage Statistics.
-   AI Usage.
-   System Health.
-   System Errors.

INDUSTRY ANALYTICS:

Evaluate:

-   Total Tenants by Industry.
-   Tenant Distribution by Business Type.
-   Tenant Distribution by Subtype.
-   Most Used Capabilities.
-   Subscription Distribution by Industry.
-   Industry Feature Usage.
-   Industry Workflow Errors.

These statistics must use aggregated data and must not expose another
Tenant's operational records.

GLOBAL AUDIT LOGS:

Track sensitive platform operations.

TELEMETRY:

Monitor:

-   API Response Times.
-   Resource Usage.
-   Database Performance.
-   Application Errors.
-   AI Service Performance.
-   Industry Workflow Failures.

AUTHORIZATION:

PlatformSuperAdmin must be separate from TenantOwner and all Tenant
roles.

A TenantOwner must never gain platform administration access.

DELIVERABLES:

-   Platform APIs.
-   Platform Dashboard.
-   Tenant Management.
-   Subscription Management.
-   Industry Analytics.
-   Global Audit Logs.
-   Telemetry.
-   Authorization Tests.

ACCEPTANCE CRITERIA:

-   Platform administrators can manage Tenants.
-   Platform administrators can manage Plans.
-   Platform administrators can monitor Subscriptions.
-   Industry statistics are accurate.
-   Tenant operational data remains isolated.
-   Platform permissions do not leak into Tenant administration.

## PHASE 12 --- PRODUCTION READINESS AND CERTIFICATION

OBJECTIVE:

Verify that the platform is ready for commercial production.

This phase contains six certification pillars.

PILLAR 1 --- AUTOMATED TESTING

Run:

-   Unit Tests.
-   Integration Tests.
-   SQL Server Tests.
-   Architecture Tests.
-   Tenant Isolation Tests.
-   Authentication Tests.
-   Authorization Tests.
-   Subscription Tests.
-   Industry Capability Tests.
-   Product Profile Tests.
-   POS Regression Tests.
-   Industry Workflow Tests.
-   AI Integration Tests.
-   Angular Tests.
-   Playwright E2E Tests.

PILLAR 2 --- SECURITY TESTING

Verify:

-   CORS.
-   JWT Tampering.
-   Tenant Spoofing.
-   SQL Injection.
-   Cross-Tenant Access.
-   PIN Brute Force.
-   Rate Limiting.
-   Noisy Neighbor.
-   File Upload Security.
-   Unauthorized Access.
-   Subscription Bypass.
-   Industry Capability Bypass.
-   Platform Permission Escalation.

PILLAR 3 --- PERFORMANCE TESTING

Target:

Up to 100 concurrent cashiers.

Measure:

-   API Response Time.
-   Database Performance.
-   CPU Usage.
-   Memory Usage.
-   Concurrent Transactions.
-   Locking.
-   Deadlocks.
-   Throughput.
-   Tenant Workload Isolation.
-   Industry Workflow Performance.
-   AI Request Performance.

PILLAR 4 --- BACKUP AND RECOVERY

Prepare:

-   Automated Backups.
-   Restore Procedures.
-   Disaster Recovery Runbooks.
-   Rollback Strategy.
-   Recovery Verification.

PILLAR 5 --- PRODUCTION CONFIGURATION

Prepare:

-   Production Environment.
-   Environment Variables.
-   Secrets Management.
-   Database Connection.
-   Logging.
-   Monitoring.
-   Health Checks.
-   Deployment Pipeline.
-   Domain.
-   SSL.
-   Production Database.
-   External AI Service Connectivity & Endpoint Configuration.
-   Secure File Storage.

PILLAR 6 --- FINAL CERTIFICATION

Produce:

-   Testing Report.
-   Security Assessment.
-   Performance Report.
-   Backup / Restore Report.
-   Deployment Documentation.
-   Production Readiness Report.
-   Industry Certification Matrix.
-   Final Release Approval.

FINAL ACCEPTANCE CRITERIA:

-   All required tests pass.
-   No unresolved High Severity Security Vulnerabilities.
-   Performance Tests pass.
-   Backup restoration is verified.
-   Production Deployment is documented.
-   Tenant Isolation is verified.
-   POS Business Logic is preserved.
-   All released Industry Workflows are certified.
-   Subscription and Entitlement enforcement is verified.
-   Final Production Release is explicitly approved.

## PHASE 13 --- WINDOWS DESKTOP FOUNDATION

OBJECTIVE:

Establish the native Windows Desktop host architecture for Finzone, enabling physical retail terminals to execute the existing Angular 19 POS cashier application within an isolated, high-performance desktop shell.

SCOPE:

-   WPF Desktop Host (`PosSystem.DesktopHost.exe`) targeting .NET 10.
-   Microsoft Edge WebView2 integration hosting the existing Angular 19 POS UI.
-   Embedded in-process ASP.NET Core Kestrel runtime listening on loopback IP `127.0.0.1`.
-   Single-instance application mutex and cashier kiosk window controls.
-   Device Registration Protocol: `POST /api/devices/register` allocating a unique `DeviceId` (GUID) bound to tenant and hardware.
-   Windows DPAPI Cryptographic Vault (`System.Security.Cryptography.ProtectedData`) securing local device tokens and cached credentials in `%LocalAppData%\Finzone\security\`.
-   Native OS Network Status Monitor detecting network transitions instantly.

## PHASE 14 --- OFFLINE POS ENGINE

OBJECTIVE:

Implement the local offline processing engine for Finzone Desktop, empowering retail cashiers to conduct uninterrupted, high-speed sales operations during internet outages using an embedded SQLite database.

SCOPE:

-   SQLite relational database deployment (`finzone_offline.db`) configured with Write-Ahead Logging (`WAL`) mode.
-   14-table local schema: `LocalProducts`, `LocalProductVariants`, `LocalCategories`, `LocalProductImages`, `LocalInventorySnapshots`, `LocalCustomers`, `LocalSales`, `LocalSaleItems`, `LocalPayments`, `SyncQueue`, `SyncConflicts`, `DeviceInfo`, `LocalSettings`, `SyncMetadata`.
-   Full product catalog initial download and incremental delta synchronization.
-   Local product image caching in `%LocalAppData%\Finzone\cache\images\`.
-   Sub-50ms offline product search by name, category, and barcode.
-   Offline sales transactions adhering strictly to approved business rules:
    -   Negative stock allowed (ADR-009).
    -   Draft sales do not deduct inventory (Rule 1).
    -   Historical purchase cost frozen at moment of sale (ADR-012).
    -   Collision-resistant local invoice numbering (`OFF-{DeviceId}-{Sequence}`).
-   Local inventory projections updating stock counts locally.
-   Local 80mm ESC/POS continuous thermal printing rendering strictly the 9 approved receipt fields without browser print dialogs.

## PHASE 15 --- CLOUD SYNCHRONIZATION ENGINE

OBJECTIVE:

Implement the bi-directional, resilient cloud synchronization engine connecting Finzone Desktop terminals with the central Finzone Cloud SaaS platform with exact-once transaction guarantees.

SCOPE:

-   Durable client-side `SyncQueue` persisting operations in SQLite until acknowledged by Cloud.
-   Background Synchronization Worker with exponential backoff and jitter.
-   Cloud Idempotency Architecture: `TenantProcessedOperations` table on SQL Server with UNIQUE constraint on `(TenantId, OperationId)`.
-   Cloud Batch Synchronization API: `POST /api/sync/operations/batch`.
-   Incremental Catalog Delta API: `GET /api/sync/catalog/delta`.
-   Multi-Device Synchronization & Inventory Reconciliation: Multiple terminals operating offline accumulate stock deductions sequentially per ADR-009.
-   Comprehensive Conflict Management Engine handling price divergence, deactivated products, expired subscriptions, and network timeouts without ever silently dropping a completed sale.

## PHASE 16 --- DESKTOP DISTRIBUTION AND CERTIFICATION

OBJECTIVE:

Package, automate, and certify the production Windows Desktop distribution for commercial release across retail stores.

SCOPE:

-   Production Windows Setup Installer (`Finzone-POS-Setup-x64.exe`) with silent WebView2 bootstrapper.
-   Non-disruptive background auto-update pipeline (Velopack / Squirrel) applying updates on restart.
-   Cloud Device Administration & Monitoring Portal in Store Settings and Platform Admin.
-   Remote device revocation and audit telemetry.
-   Five-Pillar Desktop Certification Battery:
    -   Pillar 1: Offline Functional Verification (Catalog, Cart, Payments, Receipts).
    -   Pillar 2: Reliability & Crash Recovery (Windows reboot, process kill, network drops).
    -   Pillar 3: Synchronization & Multi-Device Concurrency (Exact-once idempotency, concurrent sales).
    -   Pillar 4: Security & Device Penetration (Device revocation, DPAPI extraction, PIN lockout).
    -   Pillar 5: High-Volume Performance (50,000 products, 1,000 queued sales, disk benchmarks).
-   Issuance of Desktop Production Readiness Certificate.

## SECTION 11 --- IMPLEMENTATION PLAN REQUIREMENTS

Every phase must have its own detailed implementation plan.

Do not produce only a high-level summary.

For EACH phase, produce the following sections.

1.  PHASE OVERVIEW

-   Phase Number.
-   Phase Name.
-   Objective.
-   Current Project Status.
-   Expected Outcome.

2.  CURRENT STATE AUDIT

-   Existing implementation.
-   Existing files.
-   Existing services.
-   Existing entities.
-   Existing APIs.
-   Existing frontend components.
-   Existing tests.
-   Missing requirements.
-   Technical debt.
-   Risks.

Never invent existing files or functionality.

3.  SCOPE

Clearly define:

-   Included Work.
-   Excluded Work.
-   Dependencies.
-   Prerequisites.
-   Related Modules.

4.  ARCHITECTURE DESIGN

Include:

-   Module Responsibilities.
-   Component Architecture.
-   Data Flow.
-   Service Boundaries.
-   Inter-Module Contracts.
-   Tenant Isolation.
-   Industry Integration where applicable.

5.  DATABASE DESIGN

Where applicable, include:

-   Entity Definitions.
-   Attributes.
-   Data Types.
-   Primary Keys.
-   Foreign Keys.
-   Indexes.
-   Unique Constraints.
-   TenantId.
-   Relationships.
-   ERD.
-   Migration Sequence.
-   Rollback Plan.

Do not propose database changes in phases that prohibit them.

6.  BACKEND IMPLEMENTATION

Specify:

-   Projects.
-   Folders.
-   Files.
-   Entities.
-   Value Objects.
-   Enums.
-   Interfaces.
-   Services.
-   Repositories where appropriate.
-   Commands.
-   Queries.
-   Handlers.
-   Validators.
-   DTOs.
-   Controllers.
-   API Endpoints.
-   Authorization.
-   Logging.
-   Error Handling.
-   Transaction Boundaries.

7.  FRONTEND IMPLEMENTATION

Specify:

-   Existing Pages to Preserve.
-   Existing Pages to Modify.
-   New Pages.
-   Components.
-   Services.
-   Models.
-   Routes.
-   Guards.
-   Interceptors.
-   State Management.
-   Forms.
-   Validation.
-   UI States.
-   Error Handling.
-   Loading States.
-   Responsive Behavior.
-   Tests.

8.  INDUSTRY IMPACT

Where applicable, specify:

-   Affected Industries.
-   Industry Capabilities.
-   Product Profiles.
-   Specialized Workflows.
-   New Data Requirements.
-   Industry Settings.
-   Subscription Dependencies.
-   Permissions.
-   UI Changes.
-   Regression Risks.

9.  FILE CHANGE MATRIX

Produce a detailed table:

-   File Path.
-   Action: Create / Modify / Preserve / Delete.
-   Responsible Module.
-   Reason.
-   Dependencies.
-   Expected Changes.
-   Risk.

Do not propose deleting files without explicit evidence and
justification.

10. IMPLEMENTATION TASK BREAKDOWN

Split the phase into ordered tasks.

For each task provide:

-   Task ID.
-   Description.
-   Technical Steps.
-   Expected Files.
-   Dependencies.
-   Expected Output.
-   Validation.

11. TESTING STRATEGY

Include:

-   Unit Tests.
-   Integration Tests.
-   SQL Server Tests.
-   Architecture Tests.
-   Security Tests.
-   Regression Tests.
-   Angular Tests.
-   E2E Tests.

Specify actual test scenarios, not just test names.

12. ACCEPTANCE CRITERIA

Define measurable conditions for completion.

13. RISKS AND MITIGATIONS

Include:

-   Technical Risks.
-   Security Risks.
-   Data Risks.
-   Migration Risks.
-   Performance Risks.
-   Compatibility Risks.
-   Regression Risks.

14. DOCUMENTATION REQUIREMENTS

Specify all required technical documents.

15. PHASE CLOSURE REPORT

The final report must state:

-   Completed Tasks.
-   Incomplete Tasks.
-   Files Created.
-   Files Modified.
-   Files Preserved.
-   Files Deleted, if explicitly approved.
-   Tests Executed.
-   Actual Test Results.
-   Evidence.
-   Known Issues.
-   Deviations.
-   Remaining Risks.
-   Final Status.
-   Approval Requirement.

## SECTION 12 --- PROJECT DOCUMENTATION STRUCTURE

Before creating new documentation folders, inspect the existing
repository documentation structure.

Reuse existing directories where appropriate.

The following is a proposed target structure:

Architecture/ Architecture-Baseline.md

    Decision-Log/
        ADR-014-Hybrid-POS.md
        ADR-015-Industry-Catalog.md
        ADR-016-Industry-Capabilities.md
        ADR-017-Product-Profiles.md
        ADR-018-Industry-Workflows.md
        ADR-019-Frontend-Preservation.md

    Industry-Architecture/
        Industry-Catalog.md
        Industry-Hierarchy.md
        Capability-Catalog.md
        Product-Profiles.md
        Workflow-Catalog.md
        Industry-Compatibility-Matrix.md

        Food-Retail/
            Supermarket.md
            Grocery.md
            Butcher.md
            Poultry.md
            Fish-Market.md
            Bakery.md

        Beauty-Retail/
            Perfumes.md
            Cosmetics.md
            Skincare.md

        Fashion-Retail/
            Clothing.md
            Shoes.md
            Accessories.md

        Healthcare-Retail/
            Pharmacy.md
            Medical-Supplies.md

        Technology-Retail/
            Electronics.md
            Mobile.md
            Computers.md

        Food-Service/
            Restaurant.md
            Cafe.md
            Fast-Food.md

        Home-Retail/
            Furniture.md
            Home-Goods.md

        Construction-Retail/
            Building-Materials.md

        Luxury-Retail/
            Jewelry.md

        Books-Stationery/
            Bookstore.md
            Stationery.md

    Implementation-Phases/
        Phase-01/
        Phase-02/
        Phase-03/
        Phase-04/
        Phase-05/
        Phase-06/
        Phase-07/
        Phase-08/
        Phase-09/
        Phase-10/
        Phase-11/
        Phase-12/

The agent must not blindly create duplicate documentation.

First audit the existing documentation, then propose a final structure.

## SECTION 13 --- CODING AGENT GOVERNANCE PROTOCOL

Follow this 14-step process.

STEP 1: Read the complete approved Architecture Baseline.

STEP 2: Read the complete Implementation Roadmap.

STEP 3: Inspect the actual repository.

STEP 4: Inspect all files related to the current phase.

STEP 5: Create a Detailed Implementation Plan.

STEP 6: Identify all expected file changes.

STEP 7: Identify dependencies and risks.

STEP 8: Define tests and acceptance criteria.

STEP 9: Review the plan for architectural conflicts.

STEP 10: Submit the plan for user approval.

STEP 11: Wait for explicit approval.

STEP 12: Implement incrementally only after approval.

STEP 13: Execute builds, tests, and verification.

STEP 14: Produce a final evidence-based completion report and request
approval before moving to the next phase.

IMPORTANT:

Do not allow the coding agent to cross phase boundaries.

Do not start Phase 02 while Phase 01 is not approved.

Do not implement Phase 08 Industry Extensions while the required
architecture and database foundations are not approved.

Do not implement all Industry Catalog entries just because they are
documented.

Only implement the scope explicitly approved for the current phase.

## SECTION 14 --- SPECIAL ARCHITECTURAL RULES

1.  SHARED CORE FIRST

Shared POS Core must remain the foundation.

Industry Extensions must reuse the existing core.

2.  NO DUPLICATE POS SYSTEMS

Do not create independent POS codebases for Supermarket, Butcher,
Clothing, Pharmacy, Restaurant, and other industries.

3.  NO UNCONTROLLED CONDITIONAL LOGIC

Avoid scattering checks such as:

if (businessType == "Pharmacy")

throughout unrelated application services.

Use approved capability resolution, extension boundaries, and workflow
registration.

4.  NO UNNECESSARY GENERIC FRAMEWORKS

Do not build an overengineered plugin framework unless the actual
requirements justify it.

Keep the architecture maintainable and testable.

5.  NO GIANT PRODUCT ENTITY

Do not place every possible industry-specific field in one Product
table.

6.  NO BLIND JSON CONFIGURATION

Any JSON-based configuration must have: - A defined schema. -
Versioning. - Validation. - Ownership. - Migration Strategy. - Querying
Strategy where needed.

7.  BACKEND IS THE AUTHORITY

Frontend feature visibility is not authorization.

8.  TENANT ISOLATION IS MANDATORY

Every Industry Extension must respect Tenant isolation.

9.  SUBSCRIPTION ISOLATION IS MANDATORY

Industry Capabilities must not bypass Subscription Entitlements.

10. PRESERVE HISTORICAL DATA

Historical invoices, costs, and transaction snapshots must not be
modified by current product settings.

11. PRESERVE EXISTING FRONTEND

Do not replace the existing frontend.

12. PRESERVE EXISTING POS BUSINESS LOGIC

Any change to an existing business rule requires an explicit decision
and regression tests.

13. EVIDENCE-BASED COMPLETION

Never report a test as passed unless it was actually executed and the
result is available.

14. SQL SERVER TESTING

EF Core InMemory is not sufficient evidence for SQL Server Raw SQL,
transaction, locking, and concurrency behavior.

15. NO UNAPPROVED IMPLEMENTATION

Planning approval and implementation approval are separate.

## SECTION 15 --- REQUIRED FINAL OUTPUT FROM THE AI AGENT

After analyzing the repository and this document, produce the following
deliverables.

DELIVERABLE 1:

Updated Architecture Baseline.

DELIVERABLE 2:

Updated Architecture Decision Log.

DELIVERABLE 3:

Complete Industry Catalog.

DELIVERABLE 4:

Industry Hierarchy.

DELIVERABLE 5:

Industry Capability Catalog.

DELIVERABLE 6:

Product Profile Architecture.

DELIVERABLE 7:

Industry Workflow Catalog.

DELIVERABLE 8:

Shared POS Core vs Industry Extension Responsibility Matrix.

DELIVERABLE 9:

Updated Backend Architecture Plan.

DELIVERABLE 10:

Updated Frontend Architecture Plan that preserves the existing Angular
frontend.

DELIVERABLE 11:

Updated Database Architecture and ERD Plan.

DELIVERABLE 12:

Updated API and Contract Plan.

DELIVERABLE 13:

Updated Tenant Isolation Plan.

DELIVERABLE 14:

Updated Subscription and Entitlement Plan.

DELIVERABLE 15:

Detailed Implementation Plans for Phase 01 through Phase 12.

DELIVERABLE 16:

Industry Implementation Group Plans.

DELIVERABLE 17:

File Change Matrix for every phase.

DELIVERABLE 18:

Testing and Acceptance Criteria Matrix.

DELIVERABLE 19:

Dependency and Risk Matrix.

DELIVERABLE 20:

Implementation Sequence and Release Strategy.

DELIVERABLE 21:

Open Decisions and Approval Register.

## SECTION 16 --- OPEN DECISIONS AND APPROVAL REGISTER

Do not silently make commercial or architectural decisions that have not
been explicitly approved.

Identify unresolved decisions, including:

1.  Which Industry Groups are included in the first commercial release?
2.  Should Restaurants and Food Service be part of the first release or
    a later release?
3.  Which Industry should be the first specialized implementation after
    Generic Retail?
4.  Which capabilities belong in each subscription plan?
5.  Which specialized integrations are required initially?
6.  Which Product Profiles are required for the first release?
7.  Which Industry Settings must be configurable by the Tenant?
8.  Which reports are mandatory for each industry?
9.  Which Industry-specific workflows require separate user interfaces?
10. Which industry requirements need country-specific regulatory review?

For each unresolved decision, provide:

-   Decision ID.
-   Description.
-   Available Options.
-   Technical Impact.
-   Business Impact.
-   Recommendation.
-   Dependencies.
-   Approval Status.

Do not mark a proposed recommendation as an approved decision.

## SECTION 17 --- CURRENT PROJECT STATUS

The original roadmap status must be preserved accurately.

Phase 00: Architecturally completed to a large extent, but final
documentation corrections are pending.

Required corrections:

1.  Correct the documentation wording concerning removal of
    AllowPinUnlock.
2.  Attach evidence for the 415 executed tests or accurately state that
    the results were reported rather than verified.

Phase 01: Not implemented yet.

The next action is to prepare the detailed Phase 01 implementation plan,
review it, and obtain approval.

Phases 02 through 12: Planned only.

Do not describe future phases as implemented or completed.

The updated Industry Architecture is an additional architectural scope
that must be documented, reconciled with the original baseline, and
approved.

## SECTION 18 --- FINAL INSTRUCTIONS

Your first task is NOT to write code.

Your first task is to inspect the repository and produce a complete,
updated planning package.

Start with:

1.  Repository Audit.
2.  Existing Architecture Reconciliation.
3.  Existing Frontend Audit.
4.  Existing Backend Audit.
5.  Existing Database Audit.
6.  Existing POS Business Logic Audit.
7.  Industry Architecture Reconciliation.
8.  Updated Architecture Decision Log.
9.  Updated Phase 01--12 Roadmap.
10. Detailed Implementation Plan for Phase 01.

After producing these documents:

STOP.

Do not execute Phase 01.

Do not modify source code.

Do not create migrations.

Do not implement any Industry Extension.

Wait for explicit user review and approval.

The user must be able to review the complete implementation plan before
any code changes begin.

FINAL PRINCIPLE:

The target is one independent, scalable, secure Multi-Tenant POS SaaS
Platform.

It must preserve the existing POS system and its frontend, remove all
original customer-specific identity, support multiple business
industries through a Hybrid Architecture, isolate every Tenant, enforce
subscription-based capabilities, and provide a controlled implementation
roadmap.

The architecture must be practical, maintainable, testable, and
implementation-ready.

Never sacrifice existing POS stability for unnecessary abstraction.

END OF MASTER INSTRUCTIONS
