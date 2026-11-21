using MediatR;
using PosSystem.Application.Common.Interfaces;

namespace PosSystem.Application.Features.Onboarding.Commands.VerifyOtp;

public record VerifyOtpCommand(string PhoneNumber, string Code) : IRequest<OtpVerificationResultDto>;

public class VerifyOtpCommandHandler : IRequestHandler<VerifyOtpCommand, OtpVerificationResultDto>
{
    private readonly IPhoneVerificationService _phoneVerificationService;

    public VerifyOtpCommandHandler(IPhoneVerificationService phoneVerificationService)
    {
        _phoneVerificationService = phoneVerificationService;
    }

    public async Task<OtpVerificationResultDto> Handle(VerifyOtpCommand request, CancellationToken cancellationToken)
    {
        return await _phoneVerificationService.VerifyCodeAsync(request.PhoneNumber, request.Code, cancellationToken);
    }
}
