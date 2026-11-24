using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PosSystem.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddSalesVisibilityScopeToTenantMembership : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "SalesVisibilityScope",
                table: "TenantMemberships",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: false,
                defaultValue: "OwnSalesOnly");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "SalesVisibilityScope",
                table: "TenantMemberships");
        }
    }
}
