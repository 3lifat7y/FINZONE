using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PosSystem.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddSalesInvoiceCompletedByUserId : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "CompletedByUserId",
                table: "SalesInvoices",
                type: "int",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_SalesInvoices_CompletedByUserId",
                table: "SalesInvoices",
                column: "CompletedByUserId");

            migrationBuilder.AddForeignKey(
                name: "FK_SalesInvoices_AppUsers_CompletedByUserId",
                table: "SalesInvoices",
                column: "CompletedByUserId",
                principalTable: "AppUsers",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_SalesInvoices_AppUsers_CompletedByUserId",
                table: "SalesInvoices");

            migrationBuilder.DropIndex(
                name: "IX_SalesInvoices_CompletedByUserId",
                table: "SalesInvoices");

            migrationBuilder.DropColumn(
                name: "CompletedByUserId",
                table: "SalesInvoices");
        }
    }
}
