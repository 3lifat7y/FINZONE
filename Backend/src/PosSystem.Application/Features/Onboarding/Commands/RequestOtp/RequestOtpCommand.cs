using MediatR;
using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Application.Features.Onboarding.Commands.RequestOtp;

public record RequestOtpCommand(string PhoneNumber, string? ClientIp = null) : IRequest<OtpRequestResultDto>;

public class RequestOtpCommandHandler : IRequestHandler<RequestOtpCommand, OtpRequestResultDto>
{
    private readonly IPhoneVerificationService _phoneVerificationService;

    public RequestOtpCommandHandler(IPhoneVerificationService phoneVerificationService)
    {
        _phoneVerificationService = phoneVerificationService;
    }

    public async Task<OtpRequestResultDto> Handle(RequestOtpCommand request, CancellationToken cancellationToken)
    {
        return await _phoneVerificationService.RequestVerificationCodeAsync(request.PhoneNumber, request.ClientIp, cancellationToken);
    }
}
