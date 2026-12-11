// Live APIs are the default. Demo data is available only by explicit opt-in.
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true'
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')
