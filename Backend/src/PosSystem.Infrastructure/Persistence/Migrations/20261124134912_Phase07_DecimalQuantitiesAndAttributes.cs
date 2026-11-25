using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PosSystem.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Phase07_DecimalQuantitiesAndAttributes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Notes",
                table: "SalesInvoices",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "OrderType",
                table: "SalesInvoices",
                type: "nvarchar(30)",
                maxLength: 30,
                nullable: true);

            migrationBuilder.DropCheckConstraint(
                name: "CK_SalesInvoiceItems_QuantitySold",
                table: "SalesInvoiceItems");

            migrationBuilder.AlterColumn<decimal>(
                name: "QuantitySold",
                table: "SalesInvoiceItems",
                type: "decimal(18,3)",
                precision: 18,
                scale: 3,
                nullable: false,
                oldClrType: typeof(int),
                oldType: "int");

            migrationBuilder.AddCheckConstraint(
                name: "CK_SalesInvoiceItems_QuantitySold",
                table: "SalesInvoiceItems",
                sql: "[QuantitySold] > 0");

            migrationBuilder.AddColumn<string>(
                name: "AttributesJson",
                table: "SalesInvoiceItems",
                type: "nvarchar(2048)",
                maxLength: 2048,
                nullable: true);

            migrationBuilder.DropCheckConstraint(
                name: "CK_ReturnItems_QuantityReturned",
                table: "ReturnItems");

            migrationBuilder.AlterColumn<decimal>(
                name: "QuantityReturned",
                table: "ReturnItems",
                type: "decimal(18,3)",
                precision: 18,
                scale: 3,
                nullable: false,
                oldClrType: typeof(int),
                oldType: "int");

            migrationBuilder.AddCheckConstraint(
                name: "CK_ReturnItems_QuantityReturned",
                table: "ReturnItems",
                sql: "[QuantityReturned] > 0");

            migrationBuilder.DropCheckConstraint(
                name: "CK_PurchaseInvoiceItems_Quantity",
                table: "PurchaseInvoiceItems");

            migrationBuilder.AlterColumn<decimal>(
                name: "Quantity",
                table: "PurchaseInvoiceItems",
                type: "decimal(18,3)",
                precision: 18,
                scale: 3,
                nullable: false,
                oldClrType: typeof(int),
                oldType: "int");

            migrationBuilder.AddCheckConstraint(
                name: "CK_PurchaseInvoiceItems_Quantity",
                table: "PurchaseInvoiceItems",
                sql: "[Quantity] > 0");

            migrationBuilder.AddColumn<string>(
                name: "AttributesJson",
                table: "Products",
                type: "nvarchar(2048)",
                maxLength: 2048,
                nullable: true);

            migrationBuilder.AlterColumn<decimal>(
                name: "AvailableQuantity",
                table: "InventoryItems",
                type: "decimal(18,3)",
                precision: 18,
                scale: 3,
                nullable: false,
                oldClrType: typeof(int),
                oldType: "int");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Notes",
                table: "SalesInvoices");

            migrationBuilder.DropColumn(
                name: "OrderType",
                table: "SalesInvoices");

            migrationBuilder.DropColumn(
                name: "AttributesJson",
                table: "SalesInvoiceItems");

            migrationBuilder.DropColumn(
                name: "AttributesJson",
                table: "Products");

            migrationBuilder.DropCheckConstraint(
                name: "CK_SalesInvoiceItems_QuantitySold",
                table: "SalesInvoiceItems");

            migrationBuilder.AlterColumn<int>(
                name: "QuantitySold",
                table: "SalesInvoiceItems",
                type: "int",
                nullable: false,
                oldClrType: typeof(decimal),
                oldType: "decimal(18,3)",
                oldPrecision: 18,
                oldScale: 3);

            migrationBuilder.AddCheckConstraint(
                name: "CK_SalesInvoiceItems_QuantitySold",
                table: "SalesInvoiceItems",
                sql: "[QuantitySold] > 0");

            migrationBuilder.DropCheckConstraint(
                name: "CK_ReturnItems_QuantityReturned",
                table: "ReturnItems");

            migrationBuilder.AlterColumn<int>(
                name: "QuantityReturned",
                table: "ReturnItems",
                type: "int",
                nullable: false,
                oldClrType: typeof(decimal),
                oldType: "decimal(18,3)",
                oldPrecision: 18,
                oldScale: 3);

            migrationBuilder.AddCheckConstraint(
                name: "CK_ReturnItems_QuantityReturned",
                table: "ReturnItems",
                sql: "[QuantityReturned] > 0");

            migrationBuilder.DropCheckConstraint(
                name: "CK_PurchaseInvoiceItems_Quantity",
                table: "PurchaseInvoiceItems");

            migrationBuilder.AlterColumn<int>(
                name: "Quantity",
                table: "PurchaseInvoiceItems",
                type: "int",
                nullable: false,
                oldClrType: typeof(decimal),
                oldType: "decimal(18,3)",
                oldPrecision: 18,
                oldScale: 3);

            migrationBuilder.AddCheckConstraint(
                name: "CK_PurchaseInvoiceItems_Quantity",
                table: "PurchaseInvoiceItems",
                sql: "[Quantity] > 0");

            migrationBuilder.AlterColumn<int>(
                name: "AvailableQuantity",
                table: "InventoryItems",
                type: "int",
                nullable: false,
                oldClrType: typeof(decimal),
                oldType: "decimal(18,3)",
                oldPrecision: 18,
                oldScale: 3);
        }
    }
}
