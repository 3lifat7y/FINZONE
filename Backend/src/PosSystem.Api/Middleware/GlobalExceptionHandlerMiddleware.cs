using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using PosSystem.Application.Common.Exceptions;
using PosSystem.Domain.Exceptions;

namespace PosSystem.Api.Middleware;

/// <summary>
/// Centralized middleware capturing unhandled exceptions and transforming them into RFC 7807 ProblemDetails.
/// </summary>
public class GlobalExceptionHandlerMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<GlobalExceptionHandlerMiddleware> _logger;

    public GlobalExceptionHandlerMiddleware(RequestDelegate next, ILogger<GlobalExceptionHandlerMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await _next(context);
        }
        catch (Exception ex)
        {
            await HandleExceptionAsync(context, ex);
        }
    }

    private async Task HandleExceptionAsync(HttpContext context, Exception exception)
    {
        context.Response.ContentType = "application/problem+json";

        var (statusCode, problemDetails) = exception switch
        {
            UnauthorizedAccessException unauthorizedEx => (
                HttpStatusCode.Unauthorized,
                CreateProblemDetails(context, HttpStatusCode.Unauthorized, "Unauthorized", unauthorizedEx.Message, "UNAUTHORIZED")
            ),
            ValidationException validationEx => (
                HttpStatusCode.BadRequest,
                CreateValidationProblemDetails(context, validationEx)
            ),
            QuotaExceededException quotaEx => (
                (HttpStatusCode)429,
                CreateProblemDetails(context, (HttpStatusCode)429, "Quota Exceeded", quotaEx.Message, quotaEx.Code)
            ),
            EntitlementException entitlementEx => (
                HttpStatusCode.Forbidden,
                CreateProblemDetails(context, HttpStatusCode.Forbidden, "Forbidden", entitlementEx.Message, entitlementEx.Code)
            ),
            EntityNotFoundException notFoundEx => (
                HttpStatusCode.NotFound,
                CreateProblemDetails(context, HttpStatusCode.NotFound, "Not Found", notFoundEx.Message, notFoundEx.Code)
            ),
            BusinessRuleValidationException ruleEx when ruleEx.Code.Contains("CONFLICT") || ruleEx.Code.Contains("ALREADY_TAKEN") || ruleEx.Code.Contains("ALREADY_EXISTS") => (
                HttpStatusCode.Conflict,
                CreateProblemDetails(context, HttpStatusCode.Conflict, "Conflict", ruleEx.Message, ruleEx.Code)
            ),
            BusinessRuleValidationException ruleEx => (
                HttpStatusCode.BadRequest,
                CreateProblemDetails(context, HttpStatusCode.BadRequest, "Bad Request", ruleEx.Message, ruleEx.Code)
            ),
            DomainException domainEx => (
                HttpStatusCode.BadRequest,
                CreateProblemDetails(context, HttpStatusCode.BadRequest, "Bad Request", domainEx.Message, domainEx.Code)
            ),
            _ => (
                HttpStatusCode.InternalServerError,
                CreateInternalServerErrorDetails(context, exception)
            )
        };

        if (statusCode == HttpStatusCode.InternalServerError)
        {
            _logger.LogError(exception, "Unhandled exception occurred while processing request {Path}", context.Request.Path);
        }
        else
        {
            _logger.LogWarning(exception, "Handled exception {ExceptionType} on request {Path}: {Message}",
                exception.GetType().Name, context.Request.Path, exception.Message);
        }

        context.Response.StatusCode = (int)statusCode;
        var json = JsonSerializer.Serialize((object)problemDetails, new JsonSerializerOptions
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase
        });

        await context.Response.WriteAsync(json);
    }

    private static ProblemDetails CreateProblemDetails(HttpContext context, HttpStatusCode statusCode, string title, string detail, string? code)
    {
        var problem = new ProblemDetails
        {
            Status = (int)statusCode,
            Title = title,
            Detail = detail,
            Instance = context.Request.Path
        };

        if (!string.IsNullOrEmpty(code))
        {
            problem.Extensions["code"] = code;
        }

        problem.Extensions["traceId"] = context.TraceIdentifier;
        return problem;
    }

    private static ValidationProblemDetails CreateValidationProblemDetails(HttpContext context, ValidationException ex)
    {
        var problem = new ValidationProblemDetails(ex.Errors)
        {
            Status = StatusCodes.Status400BadRequest,
            Title = "Validation Failed",
            Detail = "One or more validation errors occurred.",
            Instance = context.Request.Path
        };

        problem.Extensions["traceId"] = context.TraceIdentifier;
        return problem;
    }

    private static ProblemDetails CreateInternalServerErrorDetails(HttpContext context, Exception ex)
    {
        var problem = new ProblemDetails
        {
            Status = StatusCodes.Status500InternalServerError,
            Title = "Internal Server Error",
            Detail = "An unexpected error occurred. Please contact system administrator.",
            Instance = context.Request.Path
        };

        problem.Extensions["traceId"] = context.TraceIdentifier;
        return problem;
    }
}
