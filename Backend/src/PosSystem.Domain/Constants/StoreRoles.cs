namespace PosSystem.Domain.Constants;

/// <summary>
/// Authoritative store-level role definitions for Finzone multi-tenant POS.
/// Roles are strictly scoped to a TenantMembership.
/// </summary>
public static class StoreRoles
{
    public const string TenantOwner = "TenantOwner";
    public const string StoreManager = "StoreManager";
    public const string Cashier = "Cashier";
    public const string StockClerk = "StockClerk";

    public static readonly IReadOnlyCollection<string> All = new[]
    {
        TenantOwner,
        StoreManager,
        Cashier,
        StockClerk
    };
}
