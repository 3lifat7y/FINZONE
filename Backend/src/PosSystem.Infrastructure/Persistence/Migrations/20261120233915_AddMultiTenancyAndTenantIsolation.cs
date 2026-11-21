using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PosSystem.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddMultiTenancyAndTenantIsolation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_BarcodeHistories_BarcodeReservations_OldBarcodeNumber",
                table: "BarcodeHistories");

            migrationBuilder.DropForeignKey(
                name: "FK_Barcodes_BarcodeReservations_BarcodeNumber",
                table: "Barcodes");

            migrationBuilder.DropForeignKey(
                name: "FK_InventoryItems_Products_ProductId",
                table: "InventoryItems");

            migrationBuilder.DropForeignKey(
                name: "FK_Products_Categories_CategoryId",
                table: "Products");

            migrationBuilder.DropForeignKey(
                name: "FK_Products_Suppliers_SupplierId",
                table: "Products");

            migrationBuilder.DropForeignKey(
                name: "FK_PurchaseInvoiceItems_Products_ProductId",
                table: "PurchaseInvoiceItems");

            migrationBuilder.DropForeignKey(
                name: "FK_PurchaseInvoiceItems_PurchaseInvoices_PurchaseInvoiceId",
                table: "PurchaseInvoiceItems");

            migrationBuilder.DropForeignKey(
                name: "FK_PurchaseInvoices_Suppliers_SupplierId",
                table: "PurchaseInvoices");

            migrationBuilder.DropForeignKey(
                name: "FK_ReturnItems_Products_ProductId",
                table: "ReturnItems");

            migrationBuilder.DropForeignKey(
                name: "FK_ReturnItems_Returns_ReturnId",
                table: "ReturnItems");

            migrationBuilder.DropForeignKey(
                name: "FK_ReturnItems_SalesInvoiceItems_SalesInvoiceItemId",
                table: "ReturnItems");

            migrationBuilder.DropForeignKey(
                name: "FK_Returns_SalesInvoices_SalesInvoiceId",
                table: "Returns");

            migrationBuilder.DropForeignKey(
                name: "FK_SalePayments_SalesInvoices_SalesInvoiceId",
                table: "SalePayments");

            migrationBuilder.DropForeignKey(
                name: "FK_SalesInvoiceItems_Products_ProductId",
                table: "SalesInvoiceItems");

            migrationBuilder.DropForeignKey(
                name: "FK_SalesInvoiceItems_SalesInvoices_SalesInvoiceId",
                table: "SalesInvoiceItems");

            migrationBuilder.DropForeignKey(
                name: "FK_SalesInvoices_Customers_CustomerId",
                table: "SalesInvoices");

            migrationBuilder.DropIndex(
                name: "IX_Suppliers_Name",
                table: "Suppliers");

            migrationBuilder.DropIndex(
                name: "IX_SalesInvoices_InvoiceNumber",
                table: "SalesInvoices");

            migrationBuilder.DropIndex(
                name: "IX_Returns_ReturnNumber",
                table: "Returns");

            migrationBuilder.DropIndex(
                name: "IX_Products_Name",
                table: "Products");

            migrationBuilder.DropIndex(
                name: "IX_InventoryItems_ProductId",
                table: "InventoryItems");

            migrationBuilder.DropIndex(
                name: "IX_Customers_PhoneNumber",
                table: "Customers");

            migrationBuilder.DropIndex(
                name: "IX_Categories_Name",
                table: "Categories");

            migrationBuilder.DropIndex(
                name: "IX_Barcodes_BarcodeNumber",
                table: "Barcodes");

            migrationBuilder.DropPrimaryKey(
                name: "PK_BarcodeReservations",
                table: "BarcodeReservations");

            migrationBuilder.DropIndex(
                name: "IX_BarcodeHistories_OldBarcodeNumber",
                table: "BarcodeHistories");

            migrationBuilder.AddColumn<Guid>(
                name: "TenantId",
                table: "Suppliers",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "TenantId",
                table: "SalesInvoices",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "TenantId",
                table: "SalesInvoiceItems",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "TenantId",
                table: "SalePayments",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "TenantId",
                table: "Returns",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "TenantId",
                table: "ReturnItems",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "TenantId",
                table: "PurchaseInvoices",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "TenantId",
                table: "PurchaseInvoiceItems",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "TenantId",
                table: "Products",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "TenantId",
                table: "InventoryItems",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "TenantId",
                table: "Customers",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "TenantId",
                table: "CustomerBalanceAdjustments",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "TenantId",
                table: "Categories",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "TenantId",
                table: "Barcodes",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "TenantId",
                table: "BarcodeReservations",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "TenantId",
                table: "BarcodeHistories",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddUniqueConstraint(
                name: "AK_Suppliers_TenantId_Id",
                table: "Suppliers",
                columns: new[] { "TenantId", "Id" });

            migrationBuilder.AddUniqueConstraint(
                name: "AK_SalesInvoices_TenantId_Id",
                table: "SalesInvoices",
                columns: new[] { "TenantId", "Id" });

            migrationBuilder.AddUniqueConstraint(
                name: "AK_SalesInvoiceItems_TenantId_Id",
                table: "SalesInvoiceItems",
                columns: new[] { "TenantId", "Id" });

            migrationBuilder.AddUniqueConstraint(
                name: "AK_Returns_TenantId_Id",
                table: "Returns",
                columns: new[] { "TenantId", "Id" });

            migrationBuilder.AddUniqueConstraint(
                name: "AK_PurchaseInvoices_TenantId_Id",
                table: "PurchaseInvoices",
                columns: new[] { "TenantId", "Id" });

            migrationBuilder.AddUniqueConstraint(
                name: "AK_Products_TenantId_Id",
                table: "Products",
                columns: new[] { "TenantId", "Id" });

            migrationBuilder.AddUniqueConstraint(
                name: "AK_Customers_TenantId_Id",
                table: "Customers",
                columns: new[] { "TenantId", "Id" });

            migrationBuilder.AddUniqueConstraint(
                name: "AK_Categories_TenantId_Id",
                table: "Categories",
                columns: new[] { "TenantId", "Id" });

            migrationBuilder.AddPrimaryKey(
                name: "PK_BarcodeReservations",
                table: "BarcodeReservations",
                columns: new[] { "TenantId", "BarcodeNumber" });

            migrationBuilder.CreateTable(
                name: "Tenants",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Slug = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false, defaultValue: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false, defaultValueSql: "GETUTCDATE()")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Tenants", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "TenantBarcodeCounters",
                columns: table => new
                {
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    LastSequenceNumber = table.Column<long>(type: "bigint", nullable: false, defaultValue: 100000L),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TenantBarcodeCounters", x => x.TenantId);
                    table.ForeignKey(
                        name: "FK_TenantBarcodeCounters_Tenants_TenantId",
                        column: x => x.TenantId,
                        principalTable: "Tenants",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "TenantInvoiceCounters",
                columns: table => new
                {
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    LastInvoiceNumber = table.Column<long>(type: "bigint", nullable: false, defaultValue: 100000L),
                    LastReturnNumber = table.Column<long>(type: "bigint", nullable: false, defaultValue: 100000L),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TenantInvoiceCounters", x => x.TenantId);
                    table.ForeignKey(
                        name: "FK_TenantInvoiceCounters_Tenants_TenantId",
                        column: x => x.TenantId,
                        principalTable: "Tenants",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Suppliers_TenantId",
                table: "Suppliers",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_Suppliers_TenantId_Name",
                table: "Suppliers",
                columns: new[] { "TenantId", "Name" },
                unique: true,
                filter: "[IsDeleted] = 0");

            migrationBuilder.CreateIndex(
                name: "IX_SalesInvoices_TenantId",
                table: "SalesInvoices",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_SalesInvoices_TenantId_CustomerId",
                table: "SalesInvoices",
                columns: new[] { "TenantId", "CustomerId" });

            migrationBuilder.CreateIndex(
                name: "IX_SalesInvoices_TenantId_InvoiceNumber",
                table: "SalesInvoices",
                columns: new[] { "TenantId", "InvoiceNumber" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_SalesInvoiceItems_TenantId",
                table: "SalesInvoiceItems",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_SalesInvoiceItems_TenantId_ProductId",
                table: "SalesInvoiceItems",
                columns: new[] { "TenantId", "ProductId" });

            migrationBuilder.CreateIndex(
                name: "IX_SalesInvoiceItems_TenantId_SalesInvoiceId",
                table: "SalesInvoiceItems",
                columns: new[] { "TenantId", "SalesInvoiceId" });

            migrationBuilder.CreateIndex(
                name: "IX_SalePayments_TenantId",
                table: "SalePayments",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_SalePayments_TenantId_SalesInvoiceId",
                table: "SalePayments",
                columns: new[] { "TenantId", "SalesInvoiceId" });

            migrationBuilder.CreateIndex(
                name: "IX_Returns_TenantId",
                table: "Returns",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_Returns_TenantId_ReturnNumber",
                table: "Returns",
                columns: new[] { "TenantId", "ReturnNumber" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Returns_TenantId_SalesInvoiceId",
                table: "Returns",
                columns: new[] { "TenantId", "SalesInvoiceId" });

            migrationBuilder.CreateIndex(
                name: "IX_ReturnItems_TenantId",
                table: "ReturnItems",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_ReturnItems_TenantId_ProductId",
                table: "ReturnItems",
                columns: new[] { "TenantId", "ProductId" });

            migrationBuilder.CreateIndex(
                name: "IX_ReturnItems_TenantId_ReturnId",
                table: "ReturnItems",
                columns: new[] { "TenantId", "ReturnId" });

            migrationBuilder.CreateIndex(
                name: "IX_ReturnItems_TenantId_SalesInvoiceItemId",
                table: "ReturnItems",
                columns: new[] { "TenantId", "SalesInvoiceItemId" });

            migrationBuilder.CreateIndex(
                name: "IX_PurchaseInvoices_TenantId",
                table: "PurchaseInvoices",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_PurchaseInvoices_TenantId_SupplierId",
                table: "PurchaseInvoices",
                columns: new[] { "TenantId", "SupplierId" });

            migrationBuilder.CreateIndex(
                name: "IX_PurchaseInvoiceItems_TenantId",
                table: "PurchaseInvoiceItems",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_PurchaseInvoiceItems_TenantId_ProductId",
                table: "PurchaseInvoiceItems",
                columns: new[] { "TenantId", "ProductId" });

            migrationBuilder.CreateIndex(
                name: "IX_PurchaseInvoiceItems_TenantId_PurchaseInvoiceId",
                table: "PurchaseInvoiceItems",
                columns: new[] { "TenantId", "PurchaseInvoiceId" });

            migrationBuilder.CreateIndex(
                name: "IX_Products_TenantId",
                table: "Products",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_Products_TenantId_CategoryId",
                table: "Products",
                columns: new[] { "TenantId", "CategoryId" });

            migrationBuilder.CreateIndex(
                name: "IX_Products_TenantId_Name",
                table: "Products",
                columns: new[] { "TenantId", "Name" });

            migrationBuilder.CreateIndex(
                name: "IX_Products_TenantId_SupplierId",
                table: "Products",
                columns: new[] { "TenantId", "SupplierId" });

            migrationBuilder.CreateIndex(
                name: "IX_InventoryItems_TenantId",
                table: "InventoryItems",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_InventoryItems_TenantId_ProductId",
                table: "InventoryItems",
                columns: new[] { "TenantId", "ProductId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Customers_TenantId",
                table: "Customers",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_Customers_TenantId_PhoneNumber",
                table: "Customers",
                columns: new[] { "TenantId", "PhoneNumber" },
                unique: true,
                filter: "[IsDeleted] = 0 AND [PhoneNumber] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_CustomerBalanceAdjustments_TenantId",
                table: "CustomerBalanceAdjustments",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_CustomerBalanceAdjustments_TenantId_CustomerId",
                table: "CustomerBalanceAdjustments",
                columns: new[] { "TenantId", "CustomerId" });

            migrationBuilder.CreateIndex(
                name: "IX_Categories_TenantId",
                table: "Categories",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_Categories_TenantId_Name",
                table: "Categories",
                columns: new[] { "TenantId", "Name" },
                unique: true,
                filter: "[IsDeleted] = 0");

            migrationBuilder.CreateIndex(
                name: "IX_Barcodes_TenantId",
                table: "Barcodes",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_Barcodes_TenantId_BarcodeNumber",
                table: "Barcodes",
                columns: new[] { "TenantId", "BarcodeNumber" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Barcodes_TenantId_ProductId",
                table: "Barcodes",
                columns: new[] { "TenantId", "ProductId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_BarcodeReservations_TenantId",
                table: "BarcodeReservations",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_BarcodeReservations_TenantId_ProductId",
                table: "BarcodeReservations",
                columns: new[] { "TenantId", "ProductId" });

            migrationBuilder.CreateIndex(
                name: "IX_BarcodeHistories_TenantId",
                table: "BarcodeHistories",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_BarcodeHistories_TenantId_OldBarcodeNumber",
                table: "BarcodeHistories",
                columns: new[] { "TenantId", "OldBarcodeNumber" });

            migrationBuilder.CreateIndex(
                name: "IX_BarcodeHistories_TenantId_ProductId",
                table: "BarcodeHistories",
                columns: new[] { "TenantId", "ProductId" });

            migrationBuilder.CreateIndex(
                name: "IX_Tenants_Slug",
                table: "Tenants",
                column: "Slug",
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_BarcodeHistories_BarcodeReservations_TenantId_OldBarcodeNumber",
                table: "BarcodeHistories",
                columns: new[] { "TenantId", "OldBarcodeNumber" },
                principalTable: "BarcodeReservations",
                principalColumns: new[] { "TenantId", "BarcodeNumber" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_BarcodeHistories_Tenants_TenantId",
                table: "BarcodeHistories",
                column: "TenantId",
                principalTable: "Tenants",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_BarcodeReservations_Tenants_TenantId",
                table: "BarcodeReservations",
                column: "TenantId",
                principalTable: "Tenants",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Barcodes_BarcodeReservations_TenantId_BarcodeNumber",
                table: "Barcodes",
                columns: new[] { "TenantId", "BarcodeNumber" },
                principalTable: "BarcodeReservations",
                principalColumns: new[] { "TenantId", "BarcodeNumber" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Barcodes_Tenants_TenantId",
                table: "Barcodes",
                column: "TenantId",
                principalTable: "Tenants",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Categories_Tenants_TenantId",
                table: "Categories",
                column: "TenantId",
                principalTable: "Tenants",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_CustomerBalanceAdjustments_Tenants_TenantId",
                table: "CustomerBalanceAdjustments",
                column: "TenantId",
                principalTable: "Tenants",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Customers_Tenants_TenantId",
                table: "Customers",
                column: "TenantId",
                principalTable: "Tenants",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_InventoryItems_Products_TenantId_ProductId",
                table: "InventoryItems",
                columns: new[] { "TenantId", "ProductId" },
                principalTable: "Products",
                principalColumns: new[] { "TenantId", "Id" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_InventoryItems_Tenants_TenantId",
                table: "InventoryItems",
                column: "TenantId",
                principalTable: "Tenants",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Products_Categories_TenantId_CategoryId",
                table: "Products",
                columns: new[] { "TenantId", "CategoryId" },
                principalTable: "Categories",
                principalColumns: new[] { "TenantId", "Id" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Products_Suppliers_TenantId_SupplierId",
                table: "Products",
                columns: new[] { "TenantId", "SupplierId" },
                principalTable: "Suppliers",
                principalColumns: new[] { "TenantId", "Id" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Products_Tenants_TenantId",
                table: "Products",
                column: "TenantId",
                principalTable: "Tenants",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_PurchaseInvoiceItems_Products_TenantId_ProductId",
                table: "PurchaseInvoiceItems",
                columns: new[] { "TenantId", "ProductId" },
                principalTable: "Products",
                principalColumns: new[] { "TenantId", "Id" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_PurchaseInvoiceItems_PurchaseInvoices_TenantId_PurchaseInvoiceId",
                table: "PurchaseInvoiceItems",
                columns: new[] { "TenantId", "PurchaseInvoiceId" },
                principalTable: "PurchaseInvoices",
                principalColumns: new[] { "TenantId", "Id" },
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_PurchaseInvoiceItems_Tenants_TenantId",
                table: "PurchaseInvoiceItems",
                column: "TenantId",
                principalTable: "Tenants",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_PurchaseInvoices_Suppliers_TenantId_SupplierId",
                table: "PurchaseInvoices",
                columns: new[] { "TenantId", "SupplierId" },
                principalTable: "Suppliers",
                principalColumns: new[] { "TenantId", "Id" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_PurchaseInvoices_Tenants_TenantId",
                table: "PurchaseInvoices",
                column: "TenantId",
                principalTable: "Tenants",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_ReturnItems_Products_TenantId_ProductId",
                table: "ReturnItems",
                columns: new[] { "TenantId", "ProductId" },
                principalTable: "Products",
                principalColumns: new[] { "TenantId", "Id" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_ReturnItems_Returns_TenantId_ReturnId",
                table: "ReturnItems",
                columns: new[] { "TenantId", "ReturnId" },
                principalTable: "Returns",
                principalColumns: new[] { "TenantId", "Id" },
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_ReturnItems_SalesInvoiceItems_TenantId_SalesInvoiceItemId",
                table: "ReturnItems",
                columns: new[] { "TenantId", "SalesInvoiceItemId" },
                principalTable: "SalesInvoiceItems",
                principalColumns: new[] { "TenantId", "Id" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_ReturnItems_Tenants_TenantId",
                table: "ReturnItems",
                column: "TenantId",
                principalTable: "Tenants",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Returns_SalesInvoices_TenantId_SalesInvoiceId",
                table: "Returns",
                columns: new[] { "TenantId", "SalesInvoiceId" },
                principalTable: "SalesInvoices",
                principalColumns: new[] { "TenantId", "Id" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Returns_Tenants_TenantId",
                table: "Returns",
                column: "TenantId",
                principalTable: "Tenants",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_SalePayments_SalesInvoices_TenantId_SalesInvoiceId",
                table: "SalePayments",
                columns: new[] { "TenantId", "SalesInvoiceId" },
                principalTable: "SalesInvoices",
                principalColumns: new[] { "TenantId", "Id" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_SalePayments_Tenants_TenantId",
                table: "SalePayments",
                column: "TenantId",
                principalTable: "Tenants",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_SalesInvoiceItems_Products_TenantId_ProductId",
                table: "SalesInvoiceItems",
                columns: new[] { "TenantId", "ProductId" },
                principalTable: "Products",
                principalColumns: new[] { "TenantId", "Id" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_SalesInvoiceItems_SalesInvoices_TenantId_SalesInvoiceId",
                table: "SalesInvoiceItems",
                columns: new[] { "TenantId", "SalesInvoiceId" },
                principalTable: "SalesInvoices",
                principalColumns: new[] { "TenantId", "Id" },
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_SalesInvoiceItems_Tenants_TenantId",
                table: "SalesInvoiceItems",
                column: "TenantId",
                principalTable: "Tenants",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_SalesInvoices_Customers_TenantId_CustomerId",
                table: "SalesInvoices",
                columns: new[] { "TenantId", "CustomerId" },
                principalTable: "Customers",
                principalColumns: new[] { "TenantId", "Id" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_SalesInvoices_Tenants_TenantId",
                table: "SalesInvoices",
                column: "TenantId",
                principalTable: "Tenants",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Suppliers_Tenants_TenantId",
                table: "Suppliers",
                column: "TenantId",
                principalTable: "Tenants",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_BarcodeHistories_BarcodeReservations_TenantId_OldBarcodeNumber",
                table: "BarcodeHistories");

            migrationBuilder.DropForeignKey(
                name: "FK_BarcodeHistories_Tenants_TenantId",
                table: "BarcodeHistories");

            migrationBuilder.DropForeignKey(
                name: "FK_BarcodeReservations_Tenants_TenantId",
                table: "BarcodeReservations");

            migrationBuilder.DropForeignKey(
                name: "FK_Barcodes_BarcodeReservations_TenantId_BarcodeNumber",
                table: "Barcodes");

            migrationBuilder.DropForeignKey(
                name: "FK_Barcodes_Tenants_TenantId",
                table: "Barcodes");

            migrationBuilder.DropForeignKey(
                name: "FK_Categories_Tenants_TenantId",
                table: "Categories");

            migrationBuilder.DropForeignKey(
                name: "FK_CustomerBalanceAdjustments_Tenants_TenantId",
                table: "CustomerBalanceAdjustments");

            migrationBuilder.DropForeignKey(
                name: "FK_Customers_Tenants_TenantId",
                table: "Customers");

            migrationBuilder.DropForeignKey(
                name: "FK_InventoryItems_Products_TenantId_ProductId",
                table: "InventoryItems");

            migrationBuilder.DropForeignKey(
                name: "FK_InventoryItems_Tenants_TenantId",
                table: "InventoryItems");

            migrationBuilder.DropForeignKey(
                name: "FK_Products_Categories_TenantId_CategoryId",
                table: "Products");

            migrationBuilder.DropForeignKey(
                name: "FK_Products_Suppliers_TenantId_SupplierId",
                table: "Products");

            migrationBuilder.DropForeignKey(
                name: "FK_Products_Tenants_TenantId",
                table: "Products");

            migrationBuilder.DropForeignKey(
                name: "FK_PurchaseInvoiceItems_Products_TenantId_ProductId",
                table: "PurchaseInvoiceItems");

            migrationBuilder.DropForeignKey(
                name: "FK_PurchaseInvoiceItems_PurchaseInvoices_TenantId_PurchaseInvoiceId",
                table: "PurchaseInvoiceItems");

            migrationBuilder.DropForeignKey(
                name: "FK_PurchaseInvoiceItems_Tenants_TenantId",
                table: "PurchaseInvoiceItems");

            migrationBuilder.DropForeignKey(
                name: "FK_PurchaseInvoices_Suppliers_TenantId_SupplierId",
                table: "PurchaseInvoices");

            migrationBuilder.DropForeignKey(
                name: "FK_PurchaseInvoices_Tenants_TenantId",
                table: "PurchaseInvoices");

            migrationBuilder.DropForeignKey(
                name: "FK_ReturnItems_Products_TenantId_ProductId",
                table: "ReturnItems");

            migrationBuilder.DropForeignKey(
                name: "FK_ReturnItems_Returns_TenantId_ReturnId",
                table: "ReturnItems");

            migrationBuilder.DropForeignKey(
                name: "FK_ReturnItems_SalesInvoiceItems_TenantId_SalesInvoiceItemId",
                table: "ReturnItems");

            migrationBuilder.DropForeignKey(
                name: "FK_ReturnItems_Tenants_TenantId",
                table: "ReturnItems");

            migrationBuilder.DropForeignKey(
                name: "FK_Returns_SalesInvoices_TenantId_SalesInvoiceId",
                table: "Returns");

            migrationBuilder.DropForeignKey(
                name: "FK_Returns_Tenants_TenantId",
                table: "Returns");

            migrationBuilder.DropForeignKey(
                name: "FK_SalePayments_SalesInvoices_TenantId_SalesInvoiceId",
                table: "SalePayments");

            migrationBuilder.DropForeignKey(
                name: "FK_SalePayments_Tenants_TenantId",
                table: "SalePayments");

            migrationBuilder.DropForeignKey(
                name: "FK_SalesInvoiceItems_Products_TenantId_ProductId",
                table: "SalesInvoiceItems");

            migrationBuilder.DropForeignKey(
                name: "FK_SalesInvoiceItems_SalesInvoices_TenantId_SalesInvoiceId",
                table: "SalesInvoiceItems");

            migrationBuilder.DropForeignKey(
                name: "FK_SalesInvoiceItems_Tenants_TenantId",
                table: "SalesInvoiceItems");

            migrationBuilder.DropForeignKey(
                name: "FK_SalesInvoices_Customers_TenantId_CustomerId",
                table: "SalesInvoices");

            migrationBuilder.DropForeignKey(
                name: "FK_SalesInvoices_Tenants_TenantId",
                table: "SalesInvoices");

            migrationBuilder.DropForeignKey(
                name: "FK_Suppliers_Tenants_TenantId",
                table: "Suppliers");

            migrationBuilder.DropTable(
                name: "TenantBarcodeCounters");

            migrationBuilder.DropTable(
                name: "TenantInvoiceCounters");

            migrationBuilder.DropTable(
                name: "Tenants");

            migrationBuilder.DropUniqueConstraint(
                name: "AK_Suppliers_TenantId_Id",
                table: "Suppliers");

            migrationBuilder.DropIndex(
                name: "IX_Suppliers_TenantId",
                table: "Suppliers");

            migrationBuilder.DropIndex(
                name: "IX_Suppliers_TenantId_Name",
                table: "Suppliers");

            migrationBuilder.DropUniqueConstraint(
                name: "AK_SalesInvoices_TenantId_Id",
                table: "SalesInvoices");

            migrationBuilder.DropIndex(
                name: "IX_SalesInvoices_TenantId",
                table: "SalesInvoices");

            migrationBuilder.DropIndex(
                name: "IX_SalesInvoices_TenantId_CustomerId",
                table: "SalesInvoices");

            migrationBuilder.DropIndex(
                name: "IX_SalesInvoices_TenantId_InvoiceNumber",
                table: "SalesInvoices");

            migrationBuilder.DropUniqueConstraint(
                name: "AK_SalesInvoiceItems_TenantId_Id",
                table: "SalesInvoiceItems");

            migrationBuilder.DropIndex(
                name: "IX_SalesInvoiceItems_TenantId",
                table: "SalesInvoiceItems");

            migrationBuilder.DropIndex(
                name: "IX_SalesInvoiceItems_TenantId_ProductId",
                table: "SalesInvoiceItems");

            migrationBuilder.DropIndex(
                name: "IX_SalesInvoiceItems_TenantId_SalesInvoiceId",
                table: "SalesInvoiceItems");

            migrationBuilder.DropIndex(
                name: "IX_SalePayments_TenantId",
                table: "SalePayments");

            migrationBuilder.DropIndex(
                name: "IX_SalePayments_TenantId_SalesInvoiceId",
                table: "SalePayments");

            migrationBuilder.DropUniqueConstraint(
                name: "AK_Returns_TenantId_Id",
                table: "Returns");

            migrationBuilder.DropIndex(
                name: "IX_Returns_TenantId",
                table: "Returns");

            migrationBuilder.DropIndex(
                name: "IX_Returns_TenantId_ReturnNumber",
                table: "Returns");

            migrationBuilder.DropIndex(
                name: "IX_Returns_TenantId_SalesInvoiceId",
                table: "Returns");

            migrationBuilder.DropIndex(
                name: "IX_ReturnItems_TenantId",
                table: "ReturnItems");

            migrationBuilder.DropIndex(
                name: "IX_ReturnItems_TenantId_ProductId",
                table: "ReturnItems");

            migrationBuilder.DropIndex(
                name: "IX_ReturnItems_TenantId_ReturnId",
                table: "ReturnItems");

            migrationBuilder.DropIndex(
                name: "IX_ReturnItems_TenantId_SalesInvoiceItemId",
                table: "ReturnItems");

            migrationBuilder.DropUniqueConstraint(
                name: "AK_PurchaseInvoices_TenantId_Id",
                table: "PurchaseInvoices");

            migrationBuilder.DropIndex(
                name: "IX_PurchaseInvoices_TenantId",
                table: "PurchaseInvoices");

            migrationBuilder.DropIndex(
                name: "IX_PurchaseInvoices_TenantId_SupplierId",
                table: "PurchaseInvoices");

            migrationBuilder.DropIndex(
                name: "IX_PurchaseInvoiceItems_TenantId",
                table: "PurchaseInvoiceItems");

            migrationBuilder.DropIndex(
                name: "IX_PurchaseInvoiceItems_TenantId_ProductId",
                table: "PurchaseInvoiceItems");

            migrationBuilder.DropIndex(
                name: "IX_PurchaseInvoiceItems_TenantId_PurchaseInvoiceId",
                table: "PurchaseInvoiceItems");

            migrationBuilder.DropUniqueConstraint(
                name: "AK_Products_TenantId_Id",
                table: "Products");

            migrationBuilder.DropIndex(
                name: "IX_Products_TenantId",
                table: "Products");

            migrationBuilder.DropIndex(
                name: "IX_Products_TenantId_CategoryId",
                table: "Products");

            migrationBuilder.DropIndex(
                name: "IX_Products_TenantId_Name",
                table: "Products");

            migrationBuilder.DropIndex(
                name: "IX_Products_TenantId_SupplierId",
                table: "Products");

            migrationBuilder.DropIndex(
                name: "IX_InventoryItems_TenantId",
                table: "InventoryItems");

            migrationBuilder.DropIndex(
                name: "IX_InventoryItems_TenantId_ProductId",
                table: "InventoryItems");

            migrationBuilder.DropUniqueConstraint(
                name: "AK_Customers_TenantId_Id",
                table: "Customers");

            migrationBuilder.DropIndex(
                name: "IX_Customers_TenantId",
                table: "Customers");

            migrationBuilder.DropIndex(
                name: "IX_Customers_TenantId_PhoneNumber",
                table: "Customers");

            migrationBuilder.DropIndex(
                name: "IX_CustomerBalanceAdjustments_TenantId",
                table: "CustomerBalanceAdjustments");

            migrationBuilder.DropIndex(
                name: "IX_CustomerBalanceAdjustments_TenantId_CustomerId",
                table: "CustomerBalanceAdjustments");

            migrationBuilder.DropUniqueConstraint(
                name: "AK_Categories_TenantId_Id",
                table: "Categories");

            migrationBuilder.DropIndex(
                name: "IX_Categories_TenantId",
                table: "Categories");

            migrationBuilder.DropIndex(
                name: "IX_Categories_TenantId_Name",
                table: "Categories");

            migrationBuilder.DropIndex(
                name: "IX_Barcodes_TenantId",
                table: "Barcodes");

            migrationBuilder.DropIndex(
                name: "IX_Barcodes_TenantId_BarcodeNumber",
                table: "Barcodes");

            migrationBuilder.DropIndex(
                name: "IX_Barcodes_TenantId_ProductId",
                table: "Barcodes");

            migrationBuilder.DropPrimaryKey(
                name: "PK_BarcodeReservations",
                table: "BarcodeReservations");

            migrationBuilder.DropIndex(
                name: "IX_BarcodeReservations_TenantId",
                table: "BarcodeReservations");

            migrationBuilder.DropIndex(
                name: "IX_BarcodeReservations_TenantId_ProductId",
                table: "BarcodeReservations");

            migrationBuilder.DropIndex(
                name: "IX_BarcodeHistories_TenantId",
                table: "BarcodeHistories");

            migrationBuilder.DropIndex(
                name: "IX_BarcodeHistories_TenantId_OldBarcodeNumber",
                table: "BarcodeHistories");

            migrationBuilder.DropIndex(
                name: "IX_BarcodeHistories_TenantId_ProductId",
                table: "BarcodeHistories");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "Suppliers");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "SalesInvoices");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "SalesInvoiceItems");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "SalePayments");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "Returns");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "ReturnItems");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "PurchaseInvoices");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "PurchaseInvoiceItems");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "Products");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "InventoryItems");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "Customers");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "CustomerBalanceAdjustments");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "Categories");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "Barcodes");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "BarcodeReservations");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "BarcodeHistories");

            migrationBuilder.AddPrimaryKey(
                name: "PK_BarcodeReservations",
                table: "BarcodeReservations",
                column: "BarcodeNumber");

            migrationBuilder.CreateIndex(
                name: "IX_Suppliers_Name",
                table: "Suppliers",
                column: "Name",
                unique: true,
                filter: "[IsDeleted] = 0");

            migrationBuilder.CreateIndex(
                name: "IX_SalesInvoices_InvoiceNumber",
                table: "SalesInvoices",
                column: "InvoiceNumber",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Returns_ReturnNumber",
                table: "Returns",
                column: "ReturnNumber",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Products_Name",
                table: "Products",
                column: "Name");

            migrationBuilder.CreateIndex(
                name: "IX_InventoryItems_ProductId",
                table: "InventoryItems",
                column: "ProductId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Customers_PhoneNumber",
                table: "Customers",
                column: "PhoneNumber",
                unique: true,
                filter: "[IsDeleted] = 0");

            migrationBuilder.CreateIndex(
                name: "IX_Categories_Name",
                table: "Categories",
                column: "Name",
                unique: true,
                filter: "[IsDeleted] = 0");

            migrationBuilder.CreateIndex(
                name: "IX_Barcodes_BarcodeNumber",
                table: "Barcodes",
                column: "BarcodeNumber",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_BarcodeHistories_OldBarcodeNumber",
                table: "BarcodeHistories",
                column: "OldBarcodeNumber");

            migrationBuilder.AddForeignKey(
                name: "FK_BarcodeHistories_BarcodeReservations_OldBarcodeNumber",
                table: "BarcodeHistories",
                column: "OldBarcodeNumber",
                principalTable: "BarcodeReservations",
                principalColumn: "BarcodeNumber",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Barcodes_BarcodeReservations_BarcodeNumber",
                table: "Barcodes",
                column: "BarcodeNumber",
                principalTable: "BarcodeReservations",
                principalColumn: "BarcodeNumber",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_InventoryItems_Products_ProductId",
                table: "InventoryItems",
                column: "ProductId",
                principalTable: "Products",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Products_Categories_CategoryId",
                table: "Products",
                column: "CategoryId",
                principalTable: "Categories",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Products_Suppliers_SupplierId",
                table: "Products",
                column: "SupplierId",
                principalTable: "Suppliers",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_PurchaseInvoiceItems_Products_ProductId",
                table: "PurchaseInvoiceItems",
                column: "ProductId",
                principalTable: "Products",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_PurchaseInvoiceItems_PurchaseInvoices_PurchaseInvoiceId",
                table: "PurchaseInvoiceItems",
                column: "PurchaseInvoiceId",
                principalTable: "PurchaseInvoices",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_PurchaseInvoices_Suppliers_SupplierId",
                table: "PurchaseInvoices",
                column: "SupplierId",
                principalTable: "Suppliers",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_ReturnItems_Products_ProductId",
                table: "ReturnItems",
                column: "ProductId",
                principalTable: "Products",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_ReturnItems_Returns_ReturnId",
                table: "ReturnItems",
                column: "ReturnId",
                principalTable: "Returns",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_ReturnItems_SalesInvoiceItems_SalesInvoiceItemId",
                table: "ReturnItems",
                column: "SalesInvoiceItemId",
                principalTable: "SalesInvoiceItems",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Returns_SalesInvoices_SalesInvoiceId",
                table: "Returns",
                column: "SalesInvoiceId",
                principalTable: "SalesInvoices",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_SalePayments_SalesInvoices_SalesInvoiceId",
                table: "SalePayments",
                column: "SalesInvoiceId",
                principalTable: "SalesInvoices",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_SalesInvoiceItems_Products_ProductId",
                table: "SalesInvoiceItems",
                column: "ProductId",
                principalTable: "Products",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_SalesInvoiceItems_SalesInvoices_SalesInvoiceId",
                table: "SalesInvoiceItems",
                column: "SalesInvoiceId",
                principalTable: "SalesInvoices",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_SalesInvoices_Customers_CustomerId",
                table: "SalesInvoices",
                column: "CustomerId",
                principalTable: "Customers",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }
    }
}
