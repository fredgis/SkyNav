/**
 * Returns the base URL for backend API calls.
 * In dev mode, Vite proxy handles /api → localhost:5002.
 * In production, VITE_API_URL points to the App Service.
 */
export function getApiBaseUrl(): string {
  return import.meta.env.VITE_API_URL || "";
}
