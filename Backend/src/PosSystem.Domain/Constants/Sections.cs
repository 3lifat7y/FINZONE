namespace PosSystem.Domain.Constants;

/// <summary>
/// Canonical section definitions matching the discovered sidebar navigation sections.
/// Selecting a section confers all capabilities belonging to that section.
/// </summary>
public static class Sections
{
    public const string Dashboard = "Dashboard";
    public const string Sales = "Sales";
    public const string Products = "Products";
    public const string Inventory = "Inventory";
    public const string Purchases = "Purchases";
    public const string Suppliers = "Suppliers";
    public const string Categories = "Categories";
    public const string Customers = "Customers";
    public const string Settings = "Settings";

    public static readonly IReadOnlyCollection<string> All = new[]
    {
        Dashboard,
        Sales,
        Products,
        Inventory,
        Purchases,
        Suppliers,
        Categories,
        Customers,
        Settings
    };
}
