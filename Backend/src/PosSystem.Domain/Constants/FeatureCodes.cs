namespace PosSystem.Domain.Constants;

public static class FeatureCodes
{
    // POS Core
    public const string PosSalesCheckout = "pos.sales_checkout";
    public const string PosBarcodeScanning = "pos.barcode_scanning";
    public const string PosDraftSales = "pos.draft_sales";
    public const string PosReturns = "pos.returns";
    public const string PosDiscounts = "pos.discounts";
    public const string PosCreditSales = "pos.credit_sales";

    // Catalog & Stock
    public const string ProductStandard = "product.standard";
    public const string ProductVariants = "product.variants";
    public const string InventoryBasicTracking = "inventory.basic_tracking";
    public const string InventoryBatches = "inventory.batches";
    public const string InventoryExpiry = "inventory.expiry";
    public const string InventoryCycleCounts = "inventory.cycle_counts";

    // Reports
    public const string ReportsDailySales = "reports.daily_sales_summary";
    public const string ReportsProfitAndLoss = "reports.profit_and_loss";
    public const string ReportsInventoryValuation = "reports.inventory_valuation";

    // AI
    public const string AiInvoiceOcr = "ai.invoice_ocr";
    public const string AiForecasting = "ai.forecasting";

    // Industry & Extensions
    public const string SalesTableManagement = "sales.table_management";
    public const string SalesKitchenOrders = "sales.kitchen_orders";
    public const string HardwareDigitalScales = "hardware.digital_scales";
    public const string StoreMultiBranch = "store.multi_branch";
}
