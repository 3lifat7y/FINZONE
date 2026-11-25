using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Api.Middleware;

/// <summary>
/// Validates authenticated terminal sessions, detecting locked registers, token version revocation,
/// and monotonic session version changes. Returns 423 Locked when a terminal is locked.
/// </summary>
public class TerminalSessionMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<TerminalSessionMiddleware> _logger;

    public TerminalSessionMiddleware(RequestDelegate next, ILogger<TerminalSessionMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context, ITerminalSessionService sessionService)
    {
        if (context.User?.Identity?.IsAuthenticated == true)
        {
            var sessionIdClaim = context.User.FindFirst("session_id")?.Value;
            if (!string.IsNullOrWhiteSpace(sessionIdClaim) && Guid.TryParse(sessionIdClaim, out var sessionId))
            {
                var path = context.Request.Path.Value?.ToLowerInvariant() ?? string.Empty;

                // Endpoints permitted even when terminal is locked
                var isExemptEndpoint = path.EndsWith("/auth/unlock-terminal") ||
                                       path.EndsWith("/auth/unlock-terminal-with-password") ||
                                       path.EndsWith("/auth/revoke-session") ||
                                       path.EndsWith("/auth/terminal-status") ||
                                       path.EndsWith("/auth/me");

                var tokenVersionClaim = context.User.FindFirst("token_version")?.Value;
                var sessionVersionClaim = context.User.FindFirst("session_version")?.Value;

                int tokenVersion = int.TryParse(tokenVersionClaim, out var tv) ? tv : 1;
                int sessionVersion = int.TryParse(sessionVersionClaim, out var sv) ? sv : 1;

                var isValid = await sessionService.ValidateSessionAsync(sessionId, tokenVersion, sessionVersion, context.RequestAborted);

                if (!isValid && !isExemptEndpoint)
                {
                    // Check if the session is locked or terminated
                    try
                    {
                        var session = await sessionService.GetSessionAsync(sessionId, context.RequestAborted);
                        if (session.IsLocked)
                        {
                            context.Response.StatusCode = StatusCodes.Status423Locked;
                            context.Response.ContentType = "application/problem+json";

                            var problemDetails = new ProblemDetails
                            {
                                Status = StatusCodes.Status423Locked,
                                Title = "Terminal Locked",
                                Detail = "Terminal session is currently locked. Please enter your personal 6-digit PIN to resume.",
                                Instance = context.Request.Path
                            };
                            problemDetails.Extensions["code"] = "TERMINAL_LOCKED";
                            await context.Response.WriteAsJsonAsync(problemDetails);
                            return;
                        }
                    }
                    catch
                    {
                        // Fallthrough to 401 Unauthorized
                    }

                    context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                    context.Response.ContentType = "application/problem+json";

                    var unauthorizedDetails = new ProblemDetails
                    {
                        Status = StatusCodes.Status401Unauthorized,
                        Title = "Session Terminated",
                        Detail = "Your session has been terminated or expired. Please log in with your phone and password.",
                        Instance = context.Request.Path
                    };
                    unauthorizedDetails.Extensions["code"] = "SESSION_TERMINATED";
                    await context.Response.WriteAsJsonAsync(unauthorizedDetails);
                    return;
                }
            }
        }

        await _next(context);
    }
}
