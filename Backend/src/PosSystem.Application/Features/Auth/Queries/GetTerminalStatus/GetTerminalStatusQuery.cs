using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using PosSystem.Application.Common.Interfaces;
using PosSystem.Application.Features.Auth.DTOs;
using PosSystem.Domain.Constants;
using PosSystem.Domain.Entities;

namespace PosSystem.Application.Features.Auth.Queries.GetTerminalStatus;

public record GetTerminalStatusQuery(bool LockOnCheck = false) : IRequest<TerminalStatusDto>;

public class GetTerminalStatusQueryHandler : IRequestHandler<GetTerminalStatusQuery, TerminalStatusDto>
{
    private readonly IApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;
    private readonly ITerminalSessionService _sessionService;
    private readonly IDateTimeProvider _dateTimeProvider;

    public GetTerminalStatusQueryHandler(
        IApplicationDbContext context,
        ICurrentUserService currentUserService,
        ITerminalSessionService sessionService,
        IDateTimeProvider dateTimeProvider)
    {
        _context = context;
        _currentUserService = currentUserService;
        _sessionService = sessionService;
        _dateTimeProvider = dateTimeProvider;
    }

    public async Task<TerminalStatusDto> Handle(GetTerminalStatusQuery request, CancellationToken cancellationToken)
    {
        var currentUserId = _currentUserService.UserId;
        if (!currentUserId.HasValue)
        {
            throw new UnauthorizedAccessException("يجب تسجيل الدخول للتحقق من حالة الجلسة.");
        }

        var tenantId = _currentUserService.TenantId;
        var sessionId = _currentUserService.SessionId;

        TerminalSession? session = null;

        if (sessionId.HasValue && sessionId.Value != Guid.Empty)
        {
            session = await _context.TerminalSessions
                .IgnoreQueryFilters()
                .Include(s => s.TenantMembership)
                .ThenInclude(m => m!.Tenant)
                .Include(s => s.User)
                .FirstOrDefaultAsync(s => s.Id == sessionId.Value, cancellationToken);
        }

        // If no sessionId in token or not found, locate active session for this user and tenant
        if (session == null && tenantId.HasValue && tenantId.Value != Guid.Empty)
        {
            session = await _context.TerminalSessions
                .IgnoreQueryFilters()
                .Include(s => s.TenantMembership)
                .ThenInclude(m => m!.Tenant)
                .Include(s => s.User)
                .Where(s => s.TenantId == tenantId.Value && s.UserId == currentUserId.Value && s.IsActive)
                .OrderByDescending(s => s.CreatedAtUtc)
                .FirstOrDefaultAsync(cancellationToken);
        }

        if (session == null || !session.IsActive)
        {
            throw new UnauthorizedAccessException("لا توجد جلسة نقطة بيع نشطة أو تم إنهاء الجلسة.");
        }

        // Verify session belongs to current user
        if (session.UserId != currentUserId.Value)
        {
            throw new UnauthorizedAccessException("الجلسة المحددة لا تنتمي إلى المستخدم الحالي.");
        }

        // Verify tenant matches if tenant is specified
        if (tenantId.HasValue && tenantId.Value != Guid.Empty && session.TenantId != tenantId.Value)
        {
            throw new UnauthorizedAccessException("الجلسة المحددة لا تنتمي إلى المتجر النشط.");
        }

        // If LockOnCheck requested and session is not yet locked, lock it server-side
        if (request.LockOnCheck && !session.IsLocked)
        {
            await _sessionService.LockSessionAsync(session.Id, currentUserId.Value, cancellationToken);
            session = await _sessionService.GetSessionAsync(session.Id, cancellationToken);
        }

        // Resolve membership
        var membership = session.TenantMembership ?? await _context.TenantMemberships
            .Include(m => m.Tenant)
            .FirstOrDefaultAsync(m => m.Id == session.TenantMembershipId, cancellationToken);

        if (membership == null)
        {
            membership = await _context.TenantMemberships
                .Include(m => m.Tenant)
                .FirstOrDefaultAsync(m => m.TenantId == session.TenantId && m.UserId == currentUserId.Value && (m.IsActive || m.Status == MembershipStatus.PendingPinEnrollment), cancellationToken);
        }

        var user = session.User ?? await _context.AppUsers
            .FirstOrDefaultAsync(u => u.Id == currentUserId.Value, cancellationToken);

        var now = _dateTimeProvider.UtcNow;
        bool isLockedOut = membership != null && membership.IsLockedOut(now);
        int? lockoutRemainingSeconds = isLockedOut && membership?.LockoutEndUtc != null
            ? (int?)Math.Max(0, Math.Ceiling((membership.LockoutEndUtc.Value - now).TotalSeconds))
            : null;

        bool requiresPinEnrollment = membership != null && membership.Status == MembershipStatus.PendingPinEnrollment;

        var effectiveRole = (user?.Role == Roles.Admin) ? Roles.Admin : (membership?.Role ?? StoreRoles.Cashier);
        var storeName = membership?.Tenant?.Name ?? "متجر";
        var fullName = user?.FullName ?? user?.Username ?? "المشغل";
        var phone = user?.PhoneNumber ?? string.Empty;

        var currency = await _context.TenantBrandings
            .AsNoTracking()
            .IgnoreQueryFilters()
            .Where(b => b.TenantId == session.TenantId)
            .Select(b => b.Currency)
            .FirstOrDefaultAsync(cancellationToken) ?? "EGP";

        var timezone = await _context.TenantSettings
            .AsNoTracking()
            .IgnoreQueryFilters()
            .Where(s => s.TenantId == session.TenantId)
            .Select(s => s.Timezone)
            .FirstOrDefaultAsync(cancellationToken) ?? "Africa/Cairo";

        return new TerminalStatusDto(
            session.Id,
            session.TenantId,
            storeName,
            membership?.Id ?? session.TenantMembershipId,
            currentUserId.Value,
            fullName,
            phone,
            effectiveRole,
            session.IsLocked || isLockedOut,
            session.IsActive,
            isLockedOut,
            lockoutRemainingSeconds,
            requiresPinEnrollment,
            membership?.PinLength,
            membership != null && !membership.PinLength.HasValue,
            currency,
            timezone
        );
    }
}
