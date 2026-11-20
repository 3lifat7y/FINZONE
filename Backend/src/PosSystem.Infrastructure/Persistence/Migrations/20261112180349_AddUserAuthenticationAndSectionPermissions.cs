using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PosSystem.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddUserAuthenticationAndSectionPermissions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "ReceivedByUserId",
                table: "PurchaseInvoices",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "FullName",
                table: "AppUsers",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "PhoneNumber",
                table: "AppUsers",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "");

            migrationBuilder.CreateTable(
                name: "UserSectionPermissions",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    SectionKey = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    AssignedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false, defaultValueSql: "GETUTCDATE()"),
                    AssignedByUserId = table.Column<int>(type: "int", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_UserSectionPermissions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_UserSectionPermissions_AppUsers_AssignedByUserId",
                        column: x => x.AssignedByUserId,
                        principalTable: "AppUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_UserSectionPermissions_AppUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AppUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PurchaseInvoices_ReceivedByUserId",
                table: "PurchaseInvoices",
                column: "ReceivedByUserId");

            migrationBuilder.Sql(@"
                UPDATE [AppUsers]
                SET [PhoneNumber] = '01004799796',
                    [FullName] = N'المدير العام',
                    [Role] = 'Admin',
                    [IsActive] = 1
                WHERE [Id] = 1 AND ([PhoneNumber] IS NULL OR [PhoneNumber] = '');
            ");

            migrationBuilder.CreateIndex(
                name: "IX_AppUsers_PhoneNumber",
                table: "AppUsers",
                column: "PhoneNumber",
                unique: true,
                filter: "[IsDeleted] = 0");

            migrationBuilder.CreateIndex(
                name: "IX_UserSectionPermissions_AssignedByUserId",
                table: "UserSectionPermissions",
                column: "AssignedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_UserSectionPermissions_UserId_SectionKey",
                table: "UserSectionPermissions",
                columns: new[] { "UserId", "SectionKey" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_PurchaseInvoices_AppUsers_ReceivedByUserId",
                table: "PurchaseInvoices",
                column: "ReceivedByUserId",
                principalTable: "AppUsers",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_PurchaseInvoices_AppUsers_ReceivedByUserId",
                table: "PurchaseInvoices");

            migrationBuilder.DropTable(
                name: "UserSectionPermissions");

            migrationBuilder.DropIndex(
                name: "IX_PurchaseInvoices_ReceivedByUserId",
                table: "PurchaseInvoices");

            migrationBuilder.DropIndex(
                name: "IX_AppUsers_PhoneNumber",
                table: "AppUsers");

            migrationBuilder.DropColumn(
                name: "ReceivedByUserId",
                table: "PurchaseInvoices");

            migrationBuilder.DropColumn(
                name: "FullName",
                table: "AppUsers");

            migrationBuilder.DropColumn(
                name: "PhoneNumber",
                table: "AppUsers");
        }
    }
}
