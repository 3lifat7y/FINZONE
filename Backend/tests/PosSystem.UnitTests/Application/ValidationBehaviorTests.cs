using FluentAssertions;
using FluentValidation;
using FluentValidation.Results;
using MediatR;
using NSubstitute;
using PosSystem.Application.Common.Behaviors;
using ValidationException = PosSystem.Application.Common.Exceptions.ValidationException;

namespace PosSystem.UnitTests.Application;

public class ValidationBehaviorTests
{
    public record TestCommand(string Name) : IRequest<string>;

    [Fact]
    public async Task Handle_WhenNoValidators_ShouldCallNext()
    {
        var validators = Enumerable.Empty<IValidator<TestCommand>>();
        var behavior = new ValidationBehavior<TestCommand, string>(validators);
        var next = Substitute.For<RequestHandlerDelegate<string>>();
        next.Invoke().Returns("Success");

        var result = await behavior.Handle(new TestCommand("Valid"), next, CancellationToken.None);

        result.Should().Be("Success");
        await next.Received(1).Invoke();
    }

    [Fact]
    public async Task Handle_WhenValidationFails_ShouldThrowValidationException()
    {
        var validator = Substitute.For<IValidator<TestCommand>>();
        var failure = new ValidationFailure("Name", "Name is required");
        validator.ValidateAsync(Arg.Any<ValidationContext<TestCommand>>(), Arg.Any<CancellationToken>())
            .Returns(new ValidationResult(new[] { failure }));

        var behavior = new ValidationBehavior<TestCommand, string>(new[] { validator });
        var next = Substitute.For<RequestHandlerDelegate<string>>();

        var act = async () => await behavior.Handle(new TestCommand(""), next, CancellationToken.None);

        var exception = await act.Should().ThrowAsync<ValidationException>();
        exception.Which.Errors.Should().ContainKey("Name");
        await next.DidNotReceive().Invoke();
    }
}
