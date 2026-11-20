/**
 * Development environment configuration for Younes Perfumes & Cosmetics POS System
 * Connects to the local ASP.NET Core Backend (PosSystem.Api) running under .NET 10 LTS
 * Reference: Backend/src/PosSystem.Api/Properties/launchSettings.json
 */
export const environment = {
  production: false,
  /**
   * Local development API endpoint.
   * Default launchSettings.json HTTPS URL: https://localhost:7101
   * Alternative HTTP URL: http://localhost:5072
   */
  apiBaseUrl: 'http://localhost:5072/api/v1',
  /**
   * Local development backend host URL
   */
  backendUrl: 'http://localhost:5072',
  /**
   * Timezone pinned for all retail calendar and reporting intervals
   */
  timeZone: 'Africa/Cairo',
  /**
   * Inactivity Auto-Lock threshold: 10 minutes (600,000 ms) per DEC-13
   */
  inactivityTimeoutMs: 600000
};
