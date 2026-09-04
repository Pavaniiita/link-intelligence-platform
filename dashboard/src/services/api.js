import axios from 'axios';

const isProd = import.meta.env.PROD;
const BASE_URL = import.meta.env.VITE_API_BASE_URL || (isProd ? 'https://link-api-gateway.onrender.com/api' : 'http://localhost:3000');

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

// Request interceptor — inject auth token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) config.headers['Authorization'] = `Bearer ${token}`;
  const apiKey = localStorage.getItem('apiKey');
  if (!token && apiKey) config.headers['X-API-Key'] = apiKey;
  return config;
});

// Response interceptor — auto-refresh on 401
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      const refreshToken = localStorage.getItem('refreshToken');
      if (refreshToken) {
        try {
          const { data } = await axios.post(`${BASE_URL}/api/users/refresh`, { refreshToken });
          localStorage.setItem('accessToken', data.accessToken);
          original.headers['Authorization'] = `Bearer ${data.accessToken}`;
          return api(original);
        } catch {
          localStorage.clear();
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

// ── Auth ──────────────────────────────────────────────────────────────────────
export const authApi = {
  register: (data) => api.post('/api/users/register', data),
  login: (data) => api.post('/api/users/login', data),
  refresh: (refreshToken) => api.post('/api/users/refresh', { refreshToken }),
  me: () => api.get('/api/users/me'),
  generateApiKey: (label) => api.post('/api/users/api-keys', { label }),
  revokeApiKey: (id) => api.delete(`/api/users/api-keys/${id}`),
};

// ── Links ─────────────────────────────────────────────────────────────────────
export const linksApi = {
  create: (data) => api.post('/api/links', data),
  list: (params) => api.get('/api/links', { params }),
  get: (id) => api.get(`/api/links/${id}`),
  update: (id, data) => api.put(`/api/links/${id}`, data),
  delete: (id) => api.delete(`/api/links/${id}`),
};

// ── Analytics ─────────────────────────────────────────────────────────────────
export const analyticsApi = {
  dashboard: () => api.get('/api/analytics/dashboard'),
  getLinkAnalytics: (linkId) => api.get(`/api/analytics/links/${linkId}`),
  getTimeSeries: (linkId, params) => api.get(`/api/analytics/links/${linkId}/timeseries`, { params }),
  getClicks: (linkId, params) => api.get(`/api/analytics/links/${linkId}/clicks`, { params }),
};
