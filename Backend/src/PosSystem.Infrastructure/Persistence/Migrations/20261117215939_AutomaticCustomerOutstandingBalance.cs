using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PosSystem.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AutomaticCustomerOutstandingBalance : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "IX_SalesInvoices_PaymentStatus",
                table: "SalesInvoices",
                column: "PaymentStatus");

            migrationBuilder.CreateIndex(
                name: "IX_SalesInvoices_Status_InvoiceDate",
                table: "SalesInvoices",
                columns: new[] { "Status", "InvoiceDate" });

            migrationBuilder.CreateIndex(
                name: "IX_PurchaseInvoices_Status",
                table: "PurchaseInvoices",
                column: "Status");

            // Safe historical data reconciliation for customers with unpaid completed sales invoices created under DEC-08
            migrationBuilder.Sql(@"
                UPDATE c
                SET c.OutstandingBalance = c.OutstandingBalance + ISNULL(inv.TotalUnpaid, 0)
                FROM Customers c
                CROSS APPLY (
                    SELECT SUM(si.RemainingAmount) AS TotalUnpaid
                    FROM SalesInvoices si
                    WHERE si.CustomerId = c.Id
                      AND si.Status = 'Completed'
                      AND si.RemainingAmount > 0
                ) inv
                WHERE inv.TotalUnpaid > 0;
            ");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
                UPDATE c
                SET c.OutstandingBalance = c.OutstandingBalance - ISNULL(inv.TotalUnpaid, 0)
                FROM Customers c
                CROSS APPLY (
                    SELECT SUM(si.RemainingAmount) AS TotalUnpaid
                    FROM SalesInvoices si
                    WHERE si.CustomerId = c.Id
                      AND si.Status = 'Completed'
                      AND si.RemainingAmount > 0
                ) inv
                WHERE inv.TotalUnpaid > 0;
            ");

            migrationBuilder.DropIndex(
                name: "IX_SalesInvoices_PaymentStatus",
                table: "SalesInvoices");

            migrationBuilder.DropIndex(
                name: "IX_SalesInvoices_Status_InvoiceDate",
                table: "SalesInvoices");

            migrationBuilder.DropIndex(
                name: "IX_PurchaseInvoices_Status",
                table: "PurchaseInvoices");
        }
    }
}
