const apiBaseUrl = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const notificationApiUrl = (import.meta.env.VITE_NOTIFICATION_API_URL || apiBaseUrl).replace(/\/+$/, '');

export function apiFetch(path, options) {
  const baseUrl = path.startsWith('/api/notifications') ? notificationApiUrl : apiBaseUrl;
  return fetch(`${baseUrl}${path}`, options);
}
