using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PosSystem.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddCashierPinLookupIndex : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "PinLookupHash",
                table: "AppUsers",
                type: "varchar(128)",
                unicode: false,
                maxLength: 128,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "UX_AppUsers_PinLookupHash_Active",
                table: "AppUsers",
                column: "PinLookupHash",
                unique: true,
                filter: "[PinLookupHash] IS NOT NULL AND [IsDeleted] = 0 AND [IsActive] = 1");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "UX_AppUsers_PinLookupHash_Active",
                table: "AppUsers");

            migrationBuilder.DropColumn(
                name: "PinLookupHash",
                table: "AppUsers");
        }
    }
}
