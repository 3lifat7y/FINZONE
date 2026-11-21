/**
 * Production environment configuration for FINZONE POS System
 * Hosted separately on RunASP.NET:
 * - Frontend: https://finzone.runasp.net/
 * - Backend API: https://nabilbackend.runasp.net/
 */
export const environment = {
  production: true,
  /**
   * Production REST API v1 Base URL pointing to the deployed .NET backend.
   */
  apiBaseUrl: 'https://nabilbackend.runasp.net/api/v1',
  /**
   * Production Backend Host root URL (without API version prefix).
   */
  backendUrl: 'https://nabilbackend.runasp.net',
  /**
   * Timezone pinned for all retail calendar and reporting intervals
   */
  timeZone: 'Africa/Cairo',
  /**
   * Inactivity Auto-Lock threshold: 10 minutes (600,000 ms) per DEC-13
   */
  inactivityTimeoutMs: 600000
};
