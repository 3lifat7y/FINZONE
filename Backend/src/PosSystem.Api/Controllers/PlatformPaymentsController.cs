using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Subscription.Models;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Api.Controllers;

[ApiController]
[Route("api/platform")]
[Authorize(Policy = "Platform.AdminOnly")]
public class PlatformPaymentsController : ControllerBase
{
    private readonly IApplicationDbContext _context;
    private readonly IPaymentService _paymentService;
    private readonly ICurrentUserService _currentUserService;
    private readonly IEntitlementService _entitlementService;

    public PlatformPaymentsController(
        IApplicationDbContext context,
        IPaymentService paymentService,
        ICurrentUserService currentUserService,
        IEntitlementService entitlementService)
    {
        _context = context;
        _paymentService = paymentService;
        _currentUserService = currentUserService;
        _entitlementService = entitlementService;
    }

    [HttpGet("manual-payments/config")]
    public async Task<ActionResult<IReadOnlyCollection<ManualPaymentConfigurationDto>>> GetAllConfigurations(CancellationToken ct)
    {
        var configs = await _context.ManualPaymentConfigurations
            .IgnoreQueryFilters()
            .AsNoTracking()
            .OrderBy(c => c.MethodCode)
            .Select(c => new ManualPaymentConfigurationDto(
                c.Id,
                c.MethodCode,
                c.DisplayName,
                c.AccountIdentifier,
                c.AccountName,
                c.Instructions,
                c.IsActive))
            .ToListAsync(ct);

        return Ok(configs);
    }

    [HttpPut("manual-payments/config/{methodCode}")]
    public async Task<ActionResult<ManualPaymentConfigurationDto>> UpdateConfiguration(
        [FromRoute] string methodCode,
        [FromBody] UpdateManualPaymentConfigRequest request,
        CancellationToken ct)
    {
        var config = await _context.ManualPaymentConfigurations
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(c => c.MethodCode == methodCode, ct)
            ?? throw new EntityNotFoundException(nameof(ManualPaymentConfiguration), methodCode);

        config.UpdateDetails(
            request.AccountIdentifier,
            request.AccountName,
            request.Instructions,
            request.IsActive,
            _currentUserService.UserId);

        await _context.SaveChangesAsync(ct);

        return Ok(new ManualPaymentConfigurationDto(
            config.Id,
            config.MethodCode,
            config.DisplayName,
            config.AccountIdentifier,
            config.AccountName,
            config.Instructions,
            config.IsActive));
    }

    [HttpGet("payments/pending-review")]
    public async Task<ActionResult<PendingPaymentsResponseDto>> GetPendingReviews(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        var items = await _paymentService.GetPendingPaymentReviewsAsync(ct);
        var pagedItems = items.Skip((page - 1) * pageSize).Take(pageSize).ToList();

        return Ok(new PendingPaymentsResponseDto(pagedItems, items.Count));
    }

    [HttpPost("payments/{id:guid}/approve")]
    public async Task<ActionResult<PaymentTransactionDto>> ApprovePayment(
        [FromRoute] Guid id,
        [FromBody] ApprovePaymentRequest request,
        CancellationToken ct)
    {
        var userId = _currentUserService.UserId ?? 1;
        var result = await _paymentService.ApprovePaymentAsync(id, userId, request.ApprovalNotes, ct);
        return Ok(result);
    }

    [HttpPost("payments/{id:guid}/reject")]
    public async Task<ActionResult<PaymentTransactionDto>> RejectPayment(
        [FromRoute] Guid id,
        [FromBody] RejectPaymentRequest request,
        CancellationToken ct)
    {
        var userId = _currentUserService.UserId ?? 1;
        var result = await _paymentService.RejectPaymentAsync(id, userId, request.RejectionReason, ct);
        return Ok(result);
    }

    [HttpPost("tenants/{tenantId:guid}/grant-subscription")]
    public async Task<ActionResult<GrantSubscriptionResponseDto>> GrantSubscription(
        [FromRoute] Guid tenantId,
        [FromBody] GrantSubscriptionRequestDto request,
        CancellationToken ct)
    {
        var tenant = await _context.Tenants
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(t => t.Id == tenantId, ct)
            ?? throw new EntityNotFoundException(nameof(Tenant), tenantId);

        var plan = await _context.SubscriptionPlans
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(p => p.Code == request.PlanCode, ct)
            ?? throw new EntityNotFoundException(nameof(SubscriptionPlan), request.PlanCode);

        var existingSub = await _context.TenantSubscriptions
            .IgnoreQueryFilters()
            .Where(s => s.TenantId == tenantId && !s.IsDeleted)
            .OrderByDescending(s => s.CreatedAtUtc)
            .FirstOrDefaultAsync(ct);

        var durationDays = Math.Max(1, request.DurationDays);
        var now = DateTime.UtcNow;
        var startDate = now;
        var endDate = now.AddDays(durationDays);

        if (existingSub != null)
        {
            existingSub.ChangePlan(plan.Id);
            existingSub.Activate(startDate, endDate);
        }
        else
        {
            var newSub = new TenantSubscription(
                tenantId,
                plan.Id,
                SubscriptionStatus.Active,
                durationDays >= 365 ? BillingCycle.Annual : BillingCycle.Monthly,
                startDate,
                endDate);
            await _context.TenantSubscriptions.AddAsync(newSub, ct);
        }

        await _context.SaveChangesAsync(ct);

        // Invalidate entitlement cache immediately
        _entitlementService.InvalidateCache(tenantId);

        return Ok(new GrantSubscriptionResponseDto(
            tenantId,
            SubscriptionStatus.Active,
            plan.Code,
            startDate,
            endDate,
            "تم منح الاشتراك الإداري بنجاح وتحديث الصلاحيات دون تسجيل حركة مالية وهمية."));
    }
}

public record PendingPaymentsResponseDto(
    IReadOnlyCollection<PendingPaymentReviewDto> Items,
    int TotalCount);

public record ApprovePaymentRequest(string? ApprovalNotes);

public record RejectPaymentRequest(string RejectionReason);

public record GrantSubscriptionRequestDto(
    string PlanCode,
    int DurationDays,
    string? GrantReason);

public record GrantSubscriptionResponseDto(
    Guid TenantId,
    string Status,
    string PlanCode,
    DateTime StartDateUtc,
    DateTime EndDateUtc,
    string Message);
