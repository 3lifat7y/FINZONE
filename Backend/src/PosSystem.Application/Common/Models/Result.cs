namespace PosSystem.Application.Common.Models;

/// <summary>
/// Functional result envelope for operations.
/// </summary>
public class Result
{
    public bool Succeeded { get; }
    public string[] Errors { get; }

    protected Result(bool succeeded, IEnumerable<string> errors)
    {
        Succeeded = succeeded;
        Errors = errors.ToArray();
    }

    public static Result Success() => new(true, Array.Empty<string>());

    public static Result Failure(IEnumerable<string> errors) => new(false, errors);

    public static Result Failure(string error) => new(false, new[] { error });
}

/// <summary>
/// Strongly-typed functional result envelope.
/// </summary>
/// <typeparam name="T">Payload type.</typeparam>
public class Result<T> : Result
{
    public T? Value { get; }

    protected Result(bool succeeded, T? value, IEnumerable<string> errors)
        : base(succeeded, errors)
    {
        Value = value;
    }

    public static Result<T> Success(T value) => new(true, value, Array.Empty<string>());

    public new static Result<T> Failure(IEnumerable<string> errors) => new(false, default, errors);

    public new static Result<T> Failure(string error) => new(false, default, new[] { error });
}
