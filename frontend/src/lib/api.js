import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'lg4_jwt_token';

const api = axios.create({
  baseURL:
    import.meta.env.VITE_API_BASE_URL ||
    (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api'),
});

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const SUSPENDED_MESSAGE = 'Your account has been suspended by an administrator.';

function isSuspendedError(error) {
  const status = error?.response?.status;
  const msg = String(error?.response?.data?.error || '');
  return status === 403 && msg.toLowerCase().includes('account is suspended');
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || '';
    const isAuthAttempt = url.includes('/auth/login') || url.includes('/auth/register');

    if (isSuspendedError(error) && !isAuthAttempt) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      if (unauthorizedHandler) {
        unauthorizedHandler({ reason: 'suspended', message: SUSPENDED_MESSAGE });
      }
    } else if (status === 401 && !isAuthAttempt) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      if (unauthorizedHandler) unauthorizedHandler({ reason: 'unauthorized' });
    }
    return Promise.reject(error);
  }
);

export function isAccountSuspendedError(error) {
  return isSuspendedError(error);
}

export function extractApiError(error, fallback = 'Something went wrong') {
  const data = error?.response?.data;
  if (!data) {
    return { message: error?.message || fallback, details: [] };
  }
  return {
    message: data.error || data.message || fallback,
    details: Array.isArray(data.details) ? data.details : [],
  };
}

export async function extractBlobError(error, fallback = 'Failed to download file') {
  const data = error?.response?.data;
  if (data instanceof Blob) {
    try {
      const parsed = JSON.parse(await data.text());
      return {
        message: parsed.error || parsed.message || fallback,
        details: Array.isArray(parsed.details) ? parsed.details : [],
      };
    } catch {
      return { message: fallback, details: [] };
    }
  }
  return extractApiError(error, fallback);
}

export async function triggerBlobDownload(url, fallbackName) {
  const res = await api.get(url, { responseType: 'blob' });
  const disposition = res.headers['content-disposition'] || '';
  const match = /filename="?([^"]+)"?/i.exec(disposition);
  const filename = match ? match[1] : fallbackName;
  const objectUrl = URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
}

export default api;
