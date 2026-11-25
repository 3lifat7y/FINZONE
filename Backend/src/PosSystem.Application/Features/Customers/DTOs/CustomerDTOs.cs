namespace PosSystem.Application.Features.Customers.DTOs;

public record CustomerDto(
    int Id,
    string Name,
    string PhoneNumber,
    decimal OutstandingBalance,
    DateTime CreatedAtUtc,
    DateTime? LastModifiedAtUtc,
    string? Allergies = null,
    string? ChronicConditions = null,
    string? InsuranceProvider = null,
    decimal? DiscountRate = null);

public record CustomerLookupDto(
    int Id,
    string Name,
    string PhoneNumber,
    decimal OutstandingBalance,
    string? Allergies = null,
    string? ChronicConditions = null,
    string? InsuranceProvider = null,
    decimal? DiscountRate = null);

public record CustomerBalanceAdjustmentDto(
    int Id,
    int CustomerId,
    decimal BalanceBefore,
    decimal AdjustmentAmount,
    decimal BalanceAfter,
    string Reason,
    DateTime AdjustedAtUtc,
    int AdjustedByUserId);
