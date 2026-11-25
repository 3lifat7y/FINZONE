namespace PosSystem.Application.Features.Settings.DTOs;

public record StorePreferencesDto(
    string Currency,
    string Timezone
);

public record UpdateStorePreferencesRequest(
    string Currency,
    string Timezone
);
