namespace PosSystem.Domain.Constants;

public static class RestaurantTableStatus
{
    public const string Available = "Available";
    public const string Occupied = "Occupied";
    public const string Reserved = "Reserved";

    public static readonly IReadOnlyList<string> All = new[] { Available, Occupied, Reserved };
}

public static class KitchenOrderStatus
{
    public const string Pending = "Pending";
    public const string Preparing = "Preparing";
    public const string Ready = "Ready";
    public const string Served = "Served";

    public static readonly IReadOnlyList<string> All = new[] { Pending, Preparing, Ready, Served };
}

public static class SerialUnitStatus
{
    public const string InStock = "InStock";
    public const string Sold = "Sold";
    public const string Returned = "Returned";
    public const string Defective = "Defective";

    public static readonly IReadOnlyList<string> All = new[] { InStock, Sold, Returned, Defective };
}

public static class PromotionRuleType
{
    public const string MultiBuy = "MultiBuy";
    public const string QuantityDiscount = "QuantityDiscount";

    public static readonly IReadOnlyList<string> All = new[] { MultiBuy, QuantityDiscount };
}

public static class ReturnDisposition
{
    public const string Restock = "Restock";
    public const string Waste = "Waste";
    public const string Defective = "Defective";
    public const string Exchange = "Exchange";

    public static readonly IReadOnlyList<string> All = new[] { Restock, Waste, Defective, Exchange };
}
