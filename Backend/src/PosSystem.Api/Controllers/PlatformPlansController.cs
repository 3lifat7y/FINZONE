using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Entities;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Api.Controllers;

[ApiController]
[Route("api/platform/subscription-plans")]
[Authorize(Policy = "Platform.AdminOnly")]
public class PlatformPlansController : ControllerBase
{
    private readonly IApplicationDbContext _context;

    public PlatformPlansController(IApplicationDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyCollection<SubscriptionPlanAdminDto>>> GetAllPlans(CancellationToken ct)
    {
        var plans = await _context.SubscriptionPlans
            .IgnoreQueryFilters()
            .Include(p => p.Features)
            .AsNoTracking()
            .OrderBy(p => p.MonthlyPrice)
            .Select(p => new SubscriptionPlanAdminDto(
                p.Id,
                p.Name,
                p.Code,
                p.Description,
                p.MonthlyPrice,
                p.AnnualPrice,
                p.MaxProducts,
                p.MaxUsers,
                p.MaxMonthlyAiScans,
                p.MaxBranches,
                p.IsActive,
                p.TrialDays,
                p.Features.Where(f => f.IsIncluded).Select(f => f.FeatureCode).ToList()))
            .ToListAsync(ct);

        return Ok(plans);
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<SubscriptionPlanAdminDto>> GetPlanById([FromRoute] Guid id, CancellationToken ct)
    {
        var plan = await _context.SubscriptionPlans
            .IgnoreQueryFilters()
            .Include(p => p.Features)
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == id, ct);

        if (plan == null)
        {
            return NotFound(new { message = $"Subscription plan with ID '{id}' was not found." });
        }

        return Ok(new SubscriptionPlanAdminDto(
            plan.Id,
            plan.Name,
            plan.Code,
            plan.Description,
            plan.MonthlyPrice,
            plan.AnnualPrice,
            plan.MaxProducts,
            plan.MaxUsers,
            plan.MaxMonthlyAiScans,
            plan.MaxBranches,
            plan.IsActive,
            plan.TrialDays,
            plan.Features.Where(f => f.IsIncluded).Select(f => f.FeatureCode).ToList()));
    }

    [HttpPut("{id:guid}/status")]
    public async Task<ActionResult> UpdatePlanStatus(
        [FromRoute] Guid id,
        [FromBody] UpdatePlanStatusRequest request,
        CancellationToken ct)
    {
        var plan = await _context.SubscriptionPlans
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(p => p.Id == id, ct)
            ?? throw new EntityNotFoundException(nameof(SubscriptionPlan), id);

        if (request.IsActive)
        {
            plan.Activate();
        }
        else
        {
            plan.Deactivate();
        }

        await _context.SaveChangesAsync(ct);
        return Ok(new { id = plan.Id, code = plan.Code, isActive = plan.IsActive });
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult> UpdatePlan(
        [FromRoute] Guid id,
        [FromBody] UpdateSubscriptionPlanRequest request,
        CancellationToken ct)
    {
        var plan = await _context.SubscriptionPlans
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(p => p.Id == id, ct)
            ?? throw new EntityNotFoundException(nameof(SubscriptionPlan), id);

        plan.SetName(request.Name);
        plan.SetPricing(request.MonthlyPrice, request.AnnualPrice);
        plan.SetQuotas(request.MaxProducts, request.MaxUsers, request.MaxMonthlyAiScans, request.MaxBranches);

        await _context.SaveChangesAsync(ct);
        return Ok(new { message = "Plan updated successfully." });
    }
}

public record SubscriptionPlanAdminDto(
    Guid Id,
    string Name,
    string Code,
    string? Description,
    decimal MonthlyPrice,
    decimal AnnualPrice,
    int MaxProducts,
    int MaxUsers,
    int MaxMonthlyAiScans,
    int MaxBranches,
    bool IsActive,
    int TrialDays,
    IReadOnlyCollection<string> Features);

public record UpdatePlanStatusRequest(bool IsActive);

public record UpdateSubscriptionPlanRequest(
    string Name,
    decimal MonthlyPrice,
    decimal AnnualPrice,
    int MaxProducts,
    int MaxUsers,
    int MaxMonthlyAiScans,
    int MaxBranches);
