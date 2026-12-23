import axios from 'axios';
export const tokenKey = 'eventoraSession';
const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api', timeout: 15000 });
api.interceptors.request.use(config => {
    const token = sessionStorage.getItem(tokenKey);
    if (token && !['/auth/login', '/auth/register', '/auth/verify-otp'].includes(config.url)) config.headers.Authorization = 'Bearer ' + token;
    return config;
});
api.interceptors.response.use(response => response, error => {
    if (error.response?.status === 401 && error.config?.headers?.Authorization) {
        sessionStorage.removeItem(tokenKey);
        window.dispatchEvent(new Event('eventora-session-expired'));
    }
    return Promise.reject(error);
});
export const messageOf = error => error.response?.data?.message || (typeof error === 'string' ? error : error.message) || 'Something went wrong.';
export default api;
