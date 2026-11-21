using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Subscription.Models;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Infrastructure.Services;

public class SubscriptionLifecycleService : ISubscriptionLifecycleService
{
    private readonly IApplicationDbContext _context;
    private readonly ILogger<SubscriptionLifecycleService> _logger;

    public SubscriptionLifecycleService(
        IApplicationDbContext context,
        ILogger<SubscriptionLifecycleService> logger)
    {
        _context = context;
        _logger = logger;
    }

    public async Task<SubscriptionDetailsDto?> GetCurrentSubscriptionAsync(Guid tenantId, CancellationToken ct = default)
    {
        if (tenantId == Guid.Empty)
            return null;

        var sub = await _context.TenantSubscriptions
            .IgnoreQueryFilters()
            .Include(s => s.Plan)
                .ThenInclude(p => p!.Features)
            .Where(s => s.TenantId == tenantId && !s.IsDeleted)
            .OrderByDescending(s => s.CreatedAtUtc)
            .FirstOrDefaultAsync(ct);

        if (sub?.Plan == null)
            return null;

        return MapToDto(sub);
    }

    public async Task<SubscriptionDetailsDto> InitializeTrialAsync(
        Guid tenantId, 
        string planCode = "Starter", 
        int trialDays = 14, 
        CancellationToken ct = default)
    {
        var plan = await _context.SubscriptionPlans
            .Include(p => p.Features)
            .FirstOrDefaultAsync(p => p.Code == planCode, ct);

        if (plan == null)
            throw new EntityNotFoundException("SubscriptionPlan", planCode);

        var existing = await _context.TenantSubscriptions
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(s => s.TenantId == tenantId && !s.IsDeleted, ct);

        if (existing != null)
        {
            if (existing.IsOperational())
                return MapToDto(existing);

            existing.StartTrial(trialDays);
            existing.ChangePlan(plan.Id);
        }
        else
        {
            existing = new TenantSubscription(tenantId, plan.Id);
            existing.StartTrial(trialDays);
            await _context.TenantSubscriptions.AddAsync(existing, ct);
        }

        await _context.SaveChangesAsync(ct);
        _logger.LogInformation("Initialized {Days}-day Trial subscription for tenant {TenantId} on plan {PlanCode}.", trialDays, tenantId, planCode);

        // Reload with features
        return (await GetCurrentSubscriptionAsync(tenantId, ct))!;
    }

    public async Task<SubscriptionDetailsDto> ActivateSubscriptionAsync(
        Guid tenantId, 
        Guid planId, 
        string billingCycle, 
        CancellationToken ct = default)
    {
        var plan = await _context.SubscriptionPlans
            .Include(p => p.Features)
            .FirstOrDefaultAsync(p => p.Id == planId, ct);

        if (plan == null)
            throw new EntityNotFoundException("SubscriptionPlan", planId);

        var existing = await _context.TenantSubscriptions
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(s => s.TenantId == tenantId && !s.IsDeleted, ct);

        var startDate = DateTime.UtcNow;
        var endDate = billingCycle == BillingCycle.Annual ? startDate.AddYears(1) : startDate.AddMonths(1);

        if (existing != null)
        {
            existing.ChangePlan(planId, billingCycle);
            existing.Activate(startDate, endDate);
        }
        else
        {
            existing = new TenantSubscription(tenantId, planId, SubscriptionStatus.Active, billingCycle, startDate, endDate);
            await _context.TenantSubscriptions.AddAsync(existing, ct);
        }

        await _context.SaveChangesAsync(ct);
        _logger.LogInformation("Activated {BillingCycle} subscription for tenant {TenantId} on plan {PlanCode}.", billingCycle, tenantId, plan.Code);

        return (await GetCurrentSubscriptionAsync(tenantId, ct))!;
    }

    public async Task<SubscriptionDetailsDto> ExtendSubscriptionAsync(
        Guid tenantId, 
        int additionalMonths, 
        CancellationToken ct = default)
    {
        if (additionalMonths <= 0)
            throw new BusinessRuleValidationException("INVALID_DURATION", "Additional months must be greater than zero.");

        var sub = await _context.TenantSubscriptions
            .IgnoreQueryFilters()
            .Include(s => s.Plan)
            .FirstOrDefaultAsync(s => s.TenantId == tenantId && !s.IsDeleted, ct);

        if (sub == null)
            throw new EntityNotFoundException("TenantSubscription", tenantId);

        var currentEnd = sub.EndDateUtc > DateTime.UtcNow ? sub.EndDateUtc : DateTime.UtcNow;
        sub.Renew(currentEnd.AddMonths(additionalMonths));

        await _context.SaveChangesAsync(ct);
        _logger.LogInformation("Extended subscription for tenant {TenantId} by {Months} months until {EndDate}.", tenantId, additionalMonths, sub.EndDateUtc);

        return (await GetCurrentSubscriptionAsync(tenantId, ct))!;
    }

    public async Task<SubscriptionDetailsDto> CancelSubscriptionAsync(
        Guid tenantId, 
        string? reason, 
        CancellationToken ct = default)
    {
        var sub = await _context.TenantSubscriptions
            .IgnoreQueryFilters()
            .Include(s => s.Plan)
            .FirstOrDefaultAsync(s => s.TenantId == tenantId && !s.IsDeleted, ct);

        if (sub == null)
            throw new EntityNotFoundException("TenantSubscription", tenantId);

        sub.Cancel(reason);
        await _context.SaveChangesAsync(ct);
        _logger.LogInformation("Subscription cancelled for tenant {TenantId}. Reason: {Reason}.", tenantId, reason ?? "N/A");

        return (await GetCurrentSubscriptionAsync(tenantId, ct))!;
    }

    public async Task<SubscriptionDetailsDto> AdminGrantSubscriptionAsync(
        Guid tenantId, 
        string planCode, 
        int durationDays, 
        string grantReason, 
        CancellationToken ct = default)
    {
        if (durationDays <= 0)
            throw new BusinessRuleValidationException("INVALID_GRANT_DURATION", "Grant duration must be greater than zero days.");
        if (string.IsNullOrWhiteSpace(grantReason))
            throw new BusinessRuleValidationException("GRANT_REASON_REQUIRED", "Administrative grant reason is required for audit.");

        var plan = await _context.SubscriptionPlans
            .Include(p => p.Features)
            .FirstOrDefaultAsync(p => p.Code == planCode, ct);

        if (plan == null)
            throw new EntityNotFoundException("SubscriptionPlan", planCode);

        var sub = await _context.TenantSubscriptions
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(s => s.TenantId == tenantId && !s.IsDeleted, ct);

        var startDate = DateTime.UtcNow;
        var endDate = startDate.AddDays(durationDays);

        if (sub != null)
        {
            sub.ChangePlan(plan.Id);
            sub.Activate(startDate, endDate);
        }
        else
        {
            sub = new TenantSubscription(tenantId, plan.Id, SubscriptionStatus.Active, BillingCycle.Monthly, startDate, endDate);
            await _context.TenantSubscriptions.AddAsync(sub, ct);
        }

        await _context.SaveChangesAsync(ct);
        _logger.LogInformation("Admin granted {Days}-day subscription on plan {PlanCode} for tenant {TenantId}. Reason: {Reason}.", durationDays, planCode, tenantId, grantReason);

        return (await GetCurrentSubscriptionAsync(tenantId, ct))!;
    }

    public async Task<int> ProcessGracePeriodsAndExpirationsAsync(CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;
        int changesCount = 0;

        // 1. Move Active subscriptions whose EndDate has passed to PastDue with 5-day grace
        var overdueActiveSubs = await _context.TenantSubscriptions
            .IgnoreQueryFilters()
            .Where(s => s.Status == SubscriptionStatus.Active && s.EndDateUtc < now && !s.IsDeleted)
            .ToListAsync(ct);

        foreach (var sub in overdueActiveSubs)
        {
            sub.MarkPastDue(graceDays: 5);
            changesCount++;
            _logger.LogWarning("Tenant {TenantId} subscription marked PastDue (5-day grace period initiated).", sub.TenantId);
        }

        // 2. Suspend subscriptions whose PastDue grace period has expired
        var expiredGraceSubs = await _context.TenantSubscriptions
            .IgnoreQueryFilters()
            .Where(s => s.Status == SubscriptionStatus.PastDue && s.GracePeriodEndsUtc.HasValue && s.GracePeriodEndsUtc.Value < now && !s.IsDeleted)
            .ToListAsync(ct);

        foreach (var sub in expiredGraceSubs)
        {
            sub.Suspend();
            changesCount++;
            _logger.LogWarning("Tenant {TenantId} subscription suspended after grace period elapsed.", sub.TenantId);
        }

        // 3. Suspend Trials whose TrialEndsUtc has passed
        var expiredTrials = await _context.TenantSubscriptions
            .IgnoreQueryFilters()
            .Where(s => s.Status == SubscriptionStatus.Trial && s.TrialEndsUtc.HasValue && s.TrialEndsUtc.Value < now && !s.IsDeleted)
            .ToListAsync(ct);

        foreach (var sub in expiredTrials)
        {
            sub.Suspend();
            changesCount++;
            _logger.LogWarning("Tenant {TenantId} trial expired and marked suspended.", sub.TenantId);
        }

        if (changesCount > 0)
        {
            await _context.SaveChangesAsync(ct);
        }

        return changesCount;
    }

    private static SubscriptionDetailsDto MapToDto(TenantSubscription sub)
    {
        var planDto = new SubscriptionPlanDto(
            sub.Plan!.Id,
            sub.Plan.Name,
            sub.Plan.Code,
            sub.Plan.Description,
            sub.Plan.MonthlyPrice,
            sub.Plan.AnnualPrice,
            sub.Plan.MaxProducts,
            sub.Plan.MaxUsers,
            sub.Plan.MaxMonthlyAiScans,
            sub.Plan.MaxBranches,
            sub.Plan.IsActive,
            sub.Plan.TrialDays);

        var features = sub.Plan.Features
            .Where(f => f.IsIncluded)
            .Select(f => f.FeatureCode)
            .ToList();

        return new SubscriptionDetailsDto(
            sub.Id,
            sub.TenantId,
            sub.Status,
            sub.BillingCycle,
            sub.StartDateUtc,
            sub.EndDateUtc,
            sub.TrialEndsUtc,
            sub.GracePeriodEndsUtc,
            sub.AutoRenew,
            sub.IsOperational(),
            planDto,
            features);
    }
}
