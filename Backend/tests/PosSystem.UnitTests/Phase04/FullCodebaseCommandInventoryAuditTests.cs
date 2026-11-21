using System.Reflection;
using MediatR;
using PosSystem.Application.Features.Auth.Commands.ChangePassword;
using PosSystem.Application.Features.Auth.Commands.ChangeSharedPin;
using PosSystem.Application.Features.Auth.Commands.EnrollPersonalPin;
using PosSystem.Application.Features.Auth.Commands.LockTerminal;
using PosSystem.Application.Features.Auth.Commands.Login;
using PosSystem.Application.Features.Auth.Commands.PinLogin;
using PosSystem.Application.Features.Auth.Commands.RecoverStoreSwitch;
using PosSystem.Application.Features.Auth.Commands.RevokeSession;
using PosSystem.Application.Features.Auth.Commands.RotateRefreshToken;
using PosSystem.Application.Features.Auth.Commands.SwitchActiveStore;
using PosSystem.Application.Features.Auth.Commands.UnlockTerminal;
using PosSystem.Application.Features.Auth.Commands.UpdatePersonalProfile;
using PosSystem.Application.Features.Barcodes.Commands.GenerateProductBarcode;
using PosSystem.Application.Features.Barcodes.Commands.RegisterManualProductBarcode;
using PosSystem.Application.Features.Categories.Commands.CreateCategory;
using PosSystem.Application.Features.Categories.Commands.DeleteCategory;
using PosSystem.Application.Features.Categories.Commands.UpdateCategory;
using PosSystem.Application.Features.Customers.Commands.AdjustCustomerBalance;
using PosSystem.Application.Features.Customers.Commands.CreateCustomer;
using PosSystem.Application.Features.Customers.Commands.DeleteCustomer;
using PosSystem.Application.Features.Customers.Commands.UpdateCustomer;
using PosSystem.Application.Features.Pos.Commands.AddPaymentToInvoice;
using PosSystem.Application.Features.Pos.Commands.CompleteSale;
using PosSystem.Application.Features.Pos.Commands.DeleteDraft;
using PosSystem.Application.Features.Pos.Commands.SaveSalesDraft;
using PosSystem.Application.Features.Products.Commands.CreateProduct;
using PosSystem.Application.Features.Products.Commands.DeleteProduct;
using PosSystem.Application.Features.Products.Commands.UpdateProduct;
using PosSystem.Application.Features.Purchases.Commands.CancelReceivedPurchaseInvoice;
using PosSystem.Application.Features.Purchases.Commands.ConfirmPurchaseReceiving;
using PosSystem.Application.Features.Purchases.Commands.CreatePurchaseInvoice;
using PosSystem.Application.Features.Purchases.Commands.DeleteDraftPurchaseInvoice;
using PosSystem.Application.Features.Purchases.Commands.UpdateReceivedPurchaseInvoice;
using PosSystem.Application.Features.Returns.Commands;
using PosSystem.Application.Features.Settings.Commands;
using PosSystem.Application.Features.Suppliers.Commands.CreateSupplier;
using PosSystem.Application.Features.Suppliers.Commands.DeleteSupplier;
using PosSystem.Application.Features.Suppliers.Commands.UpdateSupplier;
using PosSystem.Application.Features.Users.Commands.CreateUser;
using PosSystem.Application.Features.Users.Commands.DeleteUser;
using PosSystem.Application.Features.Users.Commands.ResetUserPassword;
using PosSystem.Application.Features.Users.Commands.ToggleUserStatus;
using PosSystem.Application.Features.Users.Commands.UpdateUser;
using PosSystem.Application.Features.Users.Commands.UpdateUserSections;
using Xunit;

namespace PosSystem.UnitTests.Phase04;

public class FullCodebaseCommandInventoryAuditTests
{
    public static readonly Type[] CategoryA_ActiveCommands =
    [
        typeof(CreateCategoryCommand),
        typeof(UpdateCategoryCommand),
        typeof(DeleteCategoryCommand),
        typeof(CreateCustomerCommand),
        typeof(UpdateCustomerCommand),
        typeof(DeleteCustomerCommand),
        typeof(AdjustCustomerBalanceCommand),
        typeof(CreateProductCommand),
        typeof(UpdateProductCommand),
        typeof(DeleteProductCommand),
        typeof(GenerateProductBarcodeCommand),
        typeof(RegisterManualProductBarcodeCommand),
        typeof(CreatePurchaseInvoiceCommand),
        typeof(ConfirmPurchaseReceivingCommand),
        typeof(UpdateReceivedPurchaseInvoiceCommand),
        typeof(CancelReceivedPurchaseInvoiceCommand),
        typeof(DeleteDraftPurchaseInvoiceCommand),
        typeof(CompleteSaleCommand),
        typeof(AddPaymentToInvoiceCommand),
        typeof(SaveSalesDraftCommand),
        typeof(DeleteDraftCommand),
        typeof(ProcessSaleReturnCommand),
        typeof(UpdateAutoLockSettingCommand),
        typeof(CreateSupplierCommand),
        typeof(UpdateSupplierCommand),
        typeof(DeleteSupplierCommand),
        typeof(CreateUserCommand),
        typeof(UpdateUserCommand),
        typeof(DeleteUserCommand),
        typeof(ResetUserPasswordCommand),
        typeof(ToggleUserStatusCommand),
        typeof(UpdateUserSectionsCommand),
        typeof(ChangePasswordCommand),
        typeof(UpdatePersonalProfileCommand),
        typeof(LoginCommand)
    ];

    public static readonly Type[] CategoryB_LegacyFallbackCommands =
    [
        typeof(PinLoginCommand),
        typeof(ChangeSharedPinCommand)
    ];

    public static readonly Type[] CategoryC_Phase04Commands =
    [
        typeof(SwitchActiveStoreCommand),
        typeof(RecoverStoreSwitchCommand),
        typeof(EnrollPersonalPinCommand),
        typeof(LockTerminalCommand),
        typeof(UnlockTerminalCommand),
        typeof(RevokeSessionCommand),
        typeof(RotateRefreshTokenCommand)
    ];

    [Fact]
    public void AuditedCommandInventory_CountsMatchReconciledArchitecture()
    {
        Assert.Equal(35, CategoryA_ActiveCommands.Length);
        Assert.Equal(2, CategoryB_LegacyFallbackCommands.Length);
        Assert.True(CategoryC_Phase04Commands.Length >= 5, "At least 5 Phase 04 new commands must exist.");
    }

    [Fact]
    public void AllAuditedCommands_ImplementMediatRRequest()
    {
        var allCommands = CategoryA_ActiveCommands
            .Concat(CategoryB_LegacyFallbackCommands)
            .Concat(CategoryC_Phase04Commands);

        foreach (var cmdType in allCommands)
        {
            var isRequest = cmdType.GetInterfaces().Any(i =>
                i == typeof(IBaseRequest) ||
                (i.IsGenericType && i.GetGenericTypeDefinition() == typeof(IRequest<>)));

            Assert.True(isRequest, $"Command '{cmdType.Name}' must implement MediatR IRequest.");
        }
    }

    [Fact]
    public void AllAuditedCommands_HaveRegisteredHandler()
    {
        var appAssembly = typeof(CreateCategoryCommand).Assembly;
        var allCommands = CategoryA_ActiveCommands
            .Concat(CategoryB_LegacyFallbackCommands)
            .Concat(CategoryC_Phase04Commands);

        foreach (var cmdType in allCommands)
        {
            var hasHandler = appAssembly.GetTypes().Any(t =>
                !t.IsAbstract && !t.IsInterface &&
                t.GetInterfaces().Any(i =>
                    i.IsGenericType &&
                    (i.GetGenericTypeDefinition() == typeof(IRequestHandler<>) ||
                     i.GetGenericTypeDefinition() == typeof(IRequestHandler<,>)) &&
                    i.GetGenericArguments()[0] == cmdType));

            Assert.True(hasHandler, $"Command '{cmdType.Name}' must have a concrete IRequestHandler in Application assembly.");
        }
    }
}
