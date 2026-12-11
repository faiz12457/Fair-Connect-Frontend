// Authentication always uses the backend. This flag is only for remaining prototype modules.
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true'
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')
