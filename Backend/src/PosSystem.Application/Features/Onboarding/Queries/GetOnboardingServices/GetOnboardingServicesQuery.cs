using MediatR;
using PosSystem.Application.Features.Onboarding.Models;

namespace PosSystem.Application.Features.Onboarding.Queries.GetOnboardingServices;

public record GetOnboardingServicesQuery : IRequest<IReadOnlyList<ServiceCatalogDto>>;

public class GetOnboardingServicesQueryHandler : IRequestHandler<GetOnboardingServicesQuery, IReadOnlyList<ServiceCatalogDto>>
{
    private static readonly IReadOnlyList<ServiceCatalogDto> Services =
    [
        new ServiceCatalogDto(
            Code: "POS",
            Name: "Point of Sale & Store Operations",
            NameAr: "نظام نقاط البيع وإدارة المتاجر",
            Description: "Cloud POS, inventory, billing, cashier management, barcode scanning, and multi-tenant isolation.",
            DescriptionAr: "نقاط بيع سحابية، إدارة المخزون، الفواتير، إدارة الكاشير، مسح الباركود، وعزل تام للمتاجر.",
            Icon: "monitor",
            IsAvailable: true,
            StatusBadge: "Active"
        ),
        new ServiceCatalogDto(
            Code: "ECOMMERCE",
            Name: "Online Storefront & E-Commerce",
            NameAr: "المتجر الإلكتروني والطلب الرقمي",
            Description: "Digital catalog, shopping cart, customer accounts, and online order dispatch.",
            DescriptionAr: "كتالوج إلكتروني، سلة مشتريات، حسابات العملاء، واستقبال الطلبات عبر الإنترنت.",
            Icon: "shopping-bag",
            IsAvailable: false,
            StatusBadge: "ComingSoon"
        ),
        new ServiceCatalogDto(
            Code: "ERP",
            Name: "Cloud ERP & Financial Accounting",
            NameAr: "إدارة الموارد المؤسسية والمحاسبة المالية",
            Description: "General ledger, journal entries, payroll, and asset management.",
            DescriptionAr: "دفتر الأستاذ العام، القيود اليومية، كشوف المرتبات، وإدارة الأصول الثابتة.",
            Icon: "pie-chart",
            IsAvailable: false,
            StatusBadge: "ComingSoon"
        ),
        new ServiceCatalogDto(
            Code: "LOGISTICS",
            Name: "Delivery & Fleet Logistics Hub",
            NameAr: "إدارة التوصيل والشحن الميداني",
            Description: "Driver routing, dispatch operations, and proof-of-delivery tracking.",
            DescriptionAr: "توجيه السائقين، عمليات الإرسال، وتتبع تسليم الطلبات لحظياً.",
            Icon: "truck",
            IsAvailable: false,
            StatusBadge: "ComingSoon"
        )
    ];

    public Task<IReadOnlyList<ServiceCatalogDto>> Handle(GetOnboardingServicesQuery request, CancellationToken cancellationToken)
    {
        return Task.FromResult(Services);
    }
}
