using PosSystem.Domain.Common;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Domain.Entities;

/// <summary>
/// Multi-Buy and quantity discount promotion rule entity for Retail Food / Supermarket (Sub-Phase 4.2).
/// </summary>
public class PromotionRule : AuditableEntity<int>, IAggregateRoot, ITenantEntity
{
    public Guid TenantId { get; set; }
    public string Name { get; private set; } = string.Empty;
    public int? ProductId { get; private set; }
    public int? CategoryId { get; private set; }
    public string RuleType { get; private set; } = PromotionRuleType.MultiBuy;
    public decimal RequiredQuantity { get; private set; }
    public decimal PromoPrice { get; private set; }
    public decimal DiscountPercentage { get; private set; }
    public DateTime? StartsAtUtc { get; private set; }
    public DateTime? EndsAtUtc { get; private set; }
    public bool IsActive { get; private set; } = true;

    public virtual Product? Product { get; private set; }
    public virtual Category? Category { get; private set; }

    protected PromotionRule() { }

    public PromotionRule(
        string name,
        int? productId,
        int? categoryId,
        string ruleType,
        decimal requiredQuantity,
        decimal promoPrice,
        decimal discountPercentage,
        DateTime? startsAtUtc,
        DateTime? endsAtUtc,
        bool isActive = true)
    {
        Update(name, productId, categoryId, ruleType, requiredQuantity, promoPrice, discountPercentage, startsAtUtc, endsAtUtc, isActive);
    }

    public void Update(
        string name,
        int? productId,
        int? categoryId,
        string ruleType,
        decimal requiredQuantity,
        decimal promoPrice,
        decimal discountPercentage,
        DateTime? startsAtUtc,
        DateTime? endsAtUtc,
        bool isActive)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new BusinessRuleValidationException("PROMOTION_NAME_REQUIRED", "اسم العرض الترويجي مطلوب.");
        if (!PromotionRuleType.All.Contains(ruleType))
            throw new BusinessRuleValidationException("INVALID_PROMOTION_TYPE", $"نوع العرض '{ruleType}' غير مدعوم.");
        if (requiredQuantity < 2m)
            throw new BusinessRuleValidationException("INVALID_REQUIRED_QTY", "الكمية المطلوبة لتفعيل العرض يجب أن تكون 2 على الأقل.");
        if (promoPrice < 0m)
            throw new BusinessRuleValidationException("INVALID_PROMO_PRICE", "سعر العرض لا يمكن أن يكون سالباً.");
        if (discountPercentage < 0m || discountPercentage > 100m)
            throw new BusinessRuleValidationException("INVALID_DISCOUNT_PERCENT", "نسبة الخصم يجب أن تكون بين 0 و 100.");
        if (!productId.HasValue && !categoryId.HasValue)
            throw new BusinessRuleValidationException("PROMOTION_TARGET_REQUIRED", "يجب تحديد منتج أو تصنيف مرتبط بالعرض.");

        Name = name.Trim();
        ProductId = productId;
        CategoryId = categoryId;
        RuleType = ruleType;
        RequiredQuantity = requiredQuantity;
        PromoPrice = promoPrice;
        DiscountPercentage = discountPercentage;
        StartsAtUtc = startsAtUtc;
        EndsAtUtc = endsAtUtc;
        IsActive = isActive;
    }

    public void SetActive(bool isActive) => IsActive = isActive;
}
