using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using NSubstitute;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Industry.Restaurant;
using PosSystem.Application.Features.Pos.Commands.DeleteDraft;
using PosSystem.Application.Features.Pos.Commands.SaveSalesDraft;
using PosSystem.Application.Features.Pos.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;
using PosSystem.Infrastructure.Persistence;
using PosSystem.Infrastructure.Persistence.Interceptors;
using Xunit;

namespace PosSystem.UnitTests.Phase08;

public class RestaurantModifiersAndWorkflowTests
{
    private static (ApplicationDbContext Context, Guid TenantId) CreateInMemoryContext()
    {
        var tenantId = Guid.NewGuid();
        var tenantContext = Substitute.For<ITenantContext>();
        tenantContext.TenantId.Returns(tenantId);
        tenantContext.IsResolved.Returns(true);

        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase("RestaurantWorkflowTestDb_" + Guid.NewGuid())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;

        var ctx = new ApplicationDbContext(
            options,
            tenantContext: tenantContext,
            tenantInterceptor: new TenantSaveChangesInterceptor(tenantContext));

        return (ctx, tenantId);
    }

    [Fact]
    public async Task UpsertAndDeleteModifierGroup_ShouldCreateUpdateAndSoftDeleteOptions()
    {
        var (context, _) = CreateInMemoryContext();
        var upsertHandler = new UpsertRestaurantModifierGroupCommandHandler(context);
        var getHandler = new GetRestaurantModifierGroupsQueryHandler(context);
        var deleteHandler = new DeleteRestaurantModifierGroupCommandHandler(context);

        var created = await upsertHandler.Handle(new UpsertRestaurantModifierGroupCommand(
            Id: null,
            Name: "إضافات الجبنة",
            SelectionType: "Multiple",
            IsRequired: false,
            DisplayOrder: 1,
            IsActive: true,
            Options: new List<ModifierOptionInput>
            {
                new("جبنة شيدر", 15m, true, 0),
                new("موتزاريلا", 20m, true, 1)
            }), CancellationToken.None);

        created.Name.Should().Be("إضافات الجبنة");
        created.Options.Should().HaveCount(2);
        created.Options.Sum(o => o.ExtraPrice).Should().Be(35m);

        var updated = await upsertHandler.Handle(new UpsertRestaurantModifierGroupCommand(
            Id: created.Id,
            Name: "إضافات الجبنة الفاخرة",
            SelectionType: "Single",
            IsRequired: true,
            DisplayOrder: 1,
            IsActive: true,
            Options: new List<ModifierOptionInput>
            {
                new("بارميزان", 25m, true, 0)
            }), CancellationToken.None);

        updated.SelectionType.Should().Be("Single");
        updated.IsRequired.Should().BeTrue();
        updated.Options.Should().ContainSingle(o => o.Name == "بارميزان" && o.ExtraPrice == 25m);

        await deleteHandler.Handle(new DeleteRestaurantModifierGroupCommand(created.Id), CancellationToken.None);
        var remaining = await getHandler.Handle(new GetRestaurantModifierGroupsQuery(), CancellationToken.None);
        remaining.Should().BeEmpty();
    }

    [Fact]
    public async Task UpsertModifierGroup_WhenDuplicateName_ShouldThrowValidationException()
    {
        var (context, _) = CreateInMemoryContext();
        var upsertHandler = new UpsertRestaurantModifierGroupCommandHandler(context);

        await upsertHandler.Handle(new UpsertRestaurantModifierGroupCommand(
            null, "الصوصات", "Multiple", false, 1, true,
            new List<ModifierOptionInput> { new("رانش", 10m) }), CancellationToken.None);

        var act = () => upsertHandler.Handle(new UpsertRestaurantModifierGroupCommand(
            null, "الصوصات", "Multiple", false, 2, true,
            new List<ModifierOptionInput> { new("باربيكيو", 10m) }), CancellationToken.None);

        await act.Should().ThrowAsync<BusinessRuleValidationException>();
    }

    [Fact]
    public async Task SeedDefaultModifierGroups_ShouldCreateStarterGroupsWithPricedOptions()
    {
        var (context, _) = CreateInMemoryContext();
        var seedHandler = new SeedDefaultRestaurantModifierGroupsCommandHandler(context);

        var seeded = await seedHandler.Handle(new SeedDefaultRestaurantModifierGroupsCommand(), CancellationToken.None);

        seeded.Should().HaveCount(4);
        seeded.SelectMany(g => g.Options).Should().Contain(o => o.ExtraPrice > 0m);
    }

    [Fact]
    public async Task SaveAndDeleteDraft_WithRestaurantTableId_ShouldOccupyThenReleaseTable()
    {
        var (context, _) = CreateInMemoryContext();
        var product = new Product("برجر لحم", null, null, 50m, 120m, "{\"productKind\":\"MenuDish\"}", false);
        var table = new RestaurantTable("T-1", "طاولة 1", "الصالة", 4);
        context.Products.Add(product);
        context.RestaurantTables.Add(table);
        await context.SaveChangesAsync();

        var currentUser = Substitute.For<ICurrentUserService>();
        currentUser.UserId.Returns(1);
        var numGen = Substitute.For<ISalesInvoiceNumberGenerator>();
        numGen.GenerateInvoiceNumberAsync(Arg.Any<CancellationToken>()).Returns("INV-REST-001");

        var saveHandler = new SaveSalesDraftCommandHandler(context, currentUser, numGen);
        var draft = await saveHandler.Handle(new SaveSalesDraftCommand(
            Id: null,
            CustomerId: null,
            Items: new List<DraftItemInput> { new(product.Id, 1m) },
            OrderType: "DineIn",
            Notes: "طاولة #T-1",
            RestaurantTableId: table.Id), CancellationToken.None);

        var occupiedTable = await context.RestaurantTables.FirstAsync(t => t.Id == table.Id);
        occupiedTable.Status.Should().Be(RestaurantTableStatus.Occupied);
        occupiedTable.ActiveDraftId.Should().Be(draft.Id);

        var deleteHandler = new DeleteDraftCommandHandler(context);
        await deleteHandler.Handle(new DeleteDraftCommand(draft.Id), CancellationToken.None);

        var releasedTable = await context.RestaurantTables.FirstAsync(t => t.Id == table.Id);
        releasedTable.Status.Should().Be(RestaurantTableStatus.Available);
        releasedTable.ActiveDraftId.Should().BeNull();
    }

    [Fact]
    public async Task CreateAndAdvanceKitchenOrderTicket_ShouldTransitionPendingToReady()
    {
        var (context, _) = CreateInMemoryContext();
        var createHandler = new CreateKitchenOrderTicketCommandHandler(context);
        var updateHandler = new UpdateKitchenOrderStatusCommandHandler(context);

        var ticket = await createHandler.Handle(new CreateKitchenOrderTicketCommand(
            ItemsSnapshotJson: "[{\"name\":\"برجر\",\"qty\":2}]",
            Station: "HotKitchen",
            TableName: "طاولة #T-1"), CancellationToken.None);

        ticket.Status.Should().Be(KitchenOrderStatus.Pending);

        var ready = await updateHandler.Handle(
            new UpdateKitchenOrderStatusCommand(ticket.Id, KitchenOrderStatus.Ready),
            CancellationToken.None);

        ready.Status.Should().Be(KitchenOrderStatus.Ready);
        ready.CompletedAtUtc.Should().NotBeNull();
    }
}
