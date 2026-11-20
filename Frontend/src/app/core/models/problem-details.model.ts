/**
 * RFC 7807 Problem Details for HTTP APIs (application/problem+json)
 * Authoritative error structure emitted by the ASP.NET Core 10 backend.
 * Reference: Implementation-Plans/Frontend/19-VALIDATION-AND-ERROR-HANDLING.md
 */
export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  errors?: Record<string, string[]>;
  [key: string]: unknown;
}

/**
 * Standardized client-side parsed error representation
 * ready for field-level form validation binding or toast alerts.
 */
export interface ParsedApiError {
  status: number;
  title: string;
  detail: string;
  fieldErrors: Record<string, string>;
  raw: ProblemDetails | null;
}
