using MediatR;
using Microsoft.Extensions.Logging;

namespace PosSystem.Application.Common.Behaviors;

/// <summary>
/// Pipeline behavior that logs request entry, execution time, and outcome.
/// </summary>
/// <typeparam name="TRequest">Type of MediatR request.</typeparam>
/// <typeparam name="TResponse">Type of MediatR response.</typeparam>
public class LoggingBehavior<TRequest, TResponse> : IPipelineBehavior<TRequest, TResponse>
    where TRequest : notnull
{
    private readonly ILogger<LoggingBehavior<TRequest, TResponse>> _logger;

    public LoggingBehavior(ILogger<LoggingBehavior<TRequest, TResponse>> logger)
    {
        _logger = logger;
    }

    public async Task<TResponse> Handle(TRequest request, RequestHandlerDelegate<TResponse> next, CancellationToken cancellationToken)
    {
        var requestName = typeof(TRequest).Name;
        _logger.LogInformation("Handling {RequestName}", requestName);

        var response = await next();

        _logger.LogInformation("Handled {RequestName}", requestName);
        return response;
    }
}
