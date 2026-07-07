/** 环境变量（见 .env.development / .env.example） */
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';
export const API_PROXY_TARGET = import.meta.env.VITE_API_PROXY_TARGET ?? 'http://127.0.0.1:8000';
