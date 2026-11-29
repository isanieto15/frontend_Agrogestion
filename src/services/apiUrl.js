export const PRODUCTION_API_URL = 'https://backend-lyc0.onrender.com';

export function resolveApiUrl(apiUrl, isProduction) {
  if (typeof apiUrl === 'string' && apiUrl.trim()) return apiUrl.trim();

  return isProduction ? PRODUCTION_API_URL : 'http://localhost:3000';
}
