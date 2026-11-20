namespace PosSystem.Application.Features.Customers.DTOs;

public record CustomerDto(
    int Id,
    string Name,
    string PhoneNumber,
    decimal OutstandingBalance,
    DateTime CreatedAtUtc,
    DateTime? LastModifiedAtUtc);

public record CustomerLookupDto(
    int Id,
    string Name,
    string PhoneNumber,
    decimal OutstandingBalance);

public record CustomerBalanceAdjustmentDto(
    int Id,
    int CustomerId,
    decimal BalanceBefore,
    decimal AdjustmentAmount,
    decimal BalanceAfter,
    string Reason,
    DateTime AdjustedAtUtc,
    int AdjustedByUserId);
