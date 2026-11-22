using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;

namespace PosSystem.Infrastructure.Services;

public class SalesVisibilityService : ISalesVisibilityService
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;
    private readonly ILogger<SalesVisibilityService> _logger;

    public SalesVisibilityService(
        IApplicationDbContext context,
        ICurrentUserService currentUserService,
        ILogger<SalesVisibilityService> logger)
    {
        _context = context;
        _currentUserService = currentUserService;
        _logger = logger;
    }

    public async Task<string> GetEffectiveScopeAsync(CancellationToken cancellationToken = default)
    {
        if (!_currentUserService.UserId.HasValue || _currentUserService.UserId.Value <= 0)
        {
            return SalesVisibilityScope.OwnSalesOnly;
        }

        // Platform Admin / SuperAdmin always has AllSales
        if (string.Equals(_currentUserService.Role, Roles.Admin, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(_currentUserService.Role, PlatformRoles.SuperAdmin, StringComparison.OrdinalIgnoreCase))
        {
            return SalesVisibilityScope.AllSales;
        }

        var userId = _currentUserService.UserId.Value;
        var tenantId = _currentUserService.TenantId;

        // If in tenant context, look up TenantMembership
        if (tenantId.HasValue && tenantId.Value != Guid.Empty)
        {
            var membership = await _context.TenantMemberships
                .AsNoTracking()
                .FirstOrDefaultAsync(m => m.TenantId == tenantId.Value && m.UserId == userId, cancellationToken);

            if (membership != null)
            {
                // If membership role is TenantOwner, always AllSales
                if (string.Equals(membership.Role, StoreRoles.TenantOwner, StringComparison.OrdinalIgnoreCase))
                {
                    return SalesVisibilityScope.AllSales;
                }

                if (!string.IsNullOrWhiteSpace(membership.SalesVisibilityScope) &&
                    SalesVisibilityScope.All.Contains(membership.SalesVisibilityScope))
                {
                    return membership.SalesVisibilityScope;
                }

                return SalesVisibilityScope.OwnSalesOnly;
            }
        }
        else
        {
            // Fallback: If no tenant claim in token, check if user has any TenantMembership
            var anyMembership = await _context.TenantMemberships
                .AsNoTracking()
                .FirstOrDefaultAsync(m => m.UserId == userId, cancellationToken);

            if (anyMembership != null)
            {
                if (string.Equals(anyMembership.Role, StoreRoles.TenantOwner, StringComparison.OrdinalIgnoreCase))
                {
                    return SalesVisibilityScope.AllSales;
                }

                if (!string.IsNullOrWhiteSpace(anyMembership.SalesVisibilityScope) &&
                    SalesVisibilityScope.All.Contains(anyMembership.SalesVisibilityScope))
                {
                    return anyMembership.SalesVisibilityScope;
                }
            }
        }

        return SalesVisibilityScope.OwnSalesOnly;
    }

    public async Task<IQueryable<SalesInvoice>> ApplySalesFilterAsync(IQueryable<SalesInvoice> query, CancellationToken cancellationToken = default)
    {
        var scope = await GetEffectiveScopeAsync(cancellationToken);
        if (scope == SalesVisibilityScope.AllSales)
        {
            return query;
        }

        var currentUserId = _currentUserService.UserId ?? 0;
        return query.Where(i => i.CashierUserId == currentUserId || i.CreatedByUserId == currentUserId || i.CompletedByUserId == currentUserId);
    }

    public async Task<bool> CanAccessInvoiceAsync(SalesInvoice invoice, CancellationToken cancellationToken = default)
    {
        if (invoice == null) return false;

        var scope = await GetEffectiveScopeAsync(cancellationToken);
        if (scope == SalesVisibilityScope.AllSales)
        {
            return true;
        }

        var currentUserId = _currentUserService.UserId ?? 0;
        return invoice.CashierUserId == currentUserId || invoice.CreatedByUserId == currentUserId || invoice.CompletedByUserId == currentUserId;
    }

    public async Task<bool> CanAccessInvoiceByIdAsync(int invoiceId, CancellationToken cancellationToken = default)
    {
        var scope = await GetEffectiveScopeAsync(cancellationToken);
        if (scope == SalesVisibilityScope.AllSales)
        {
            return await _context.SalesInvoices.AnyAsync(i => i.Id == invoiceId, cancellationToken);
        }

        var currentUserId = _currentUserService.UserId ?? 0;
        return await _context.SalesInvoices.AnyAsync(
            i => i.Id == invoiceId && (i.CashierUserId == currentUserId || i.CreatedByUserId == currentUserId || i.CompletedByUserId == currentUserId),
            cancellationToken);
    }
}
