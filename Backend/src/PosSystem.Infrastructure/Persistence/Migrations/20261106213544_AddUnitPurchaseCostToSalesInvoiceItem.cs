using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PosSystem.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddUnitPurchaseCostToSalesInvoiceItem : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "UnitPurchaseCost",
                table: "SalesInvoiceItems",
                type: "decimal(18,4)",
                precision: 18,
                scale: 4,
                nullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "CK_SalesInvoiceItems_UnitPurchaseCost",
                table: "SalesInvoiceItems",
                sql: "[UnitPurchaseCost] IS NULL OR [UnitPurchaseCost] >= 0");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_SalesInvoiceItems_UnitPurchaseCost",
                table: "SalesInvoiceItems");

            migrationBuilder.DropColumn(
                name: "UnitPurchaseCost",
                table: "SalesInvoiceItems");
        }
    }
}
