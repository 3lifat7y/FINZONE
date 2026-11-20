using MediatR;
using PosSystem.Application.Features.Users.DTOs;
using PosSystem.Domain.Constants;

namespace PosSystem.Application.Features.Users.Queries.GetAvailableSections;

public record GetAvailableSectionsQuery : IRequest<IReadOnlyList<SectionMetadataDto>>;

public class GetAvailableSectionsQueryHandler : IRequestHandler<GetAvailableSectionsQuery, IReadOnlyList<SectionMetadataDto>>
{
    private static readonly IReadOnlyList<SectionMetadataDto> SectionsMetadata = new List<SectionMetadataDto>
    {
        new(Sections.Dashboard, "لوحة التحكم", "يشمل مؤشرات الأداء والعمليات اليومية وإجمالي المبيعات والمدفوعات"),
        new(Sections.Sales, "المبيعات والكاشير", "يشمل نقطة البيع، سجل المبيعات، المبيعات الآجلة، وتحصيل الأقساط، والمرتجعات"),
        new(Sections.Products, "المنتجات والباركود", "يشمل دليل الكتالوج، وإضافة وتعديل المنتجات، وطباعة ملصقات الباركود"),
        new(Sections.Inventory, "مراقبة المخزون", "يشمل متابعة الأرصدة الفعلية للمخزون وحركات الصرف والإيداع"),
        new(Sections.Purchases, "المشتريات والتوريد", "يشمل فواتير التوريد، الاستلام الفعلي بالمخزن، وإدارة المشتريات"),
        new(Sections.Suppliers, "الموردين", "يشمل دليل الموردين، بيانات الاتصال، وسجل الموردين المعتمدين"),
        new(Sections.Categories, "التصنيفات", "يشمل إدارة أقسام وتصنيفات العطور ومستحضرات التجميل"),
        new(Sections.Customers, "سجل العملاء والأرصدة", "يشمل دليل العملاء، وتعديل ومتابعة الأرصدة المالية المستقلة"),
        new(Sections.Settings, "إعدادات النظام العامة", "يشمل ضبط القفل التلقائي وإعدادات الطابعات الحرارية")
    };

    public Task<IReadOnlyList<SectionMetadataDto>> Handle(GetAvailableSectionsQuery request, CancellationToken cancellationToken)
    {
        return Task.FromResult(SectionsMetadata);
    }
}
