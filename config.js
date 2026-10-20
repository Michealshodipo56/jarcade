/**
 * JARCADE API — production config
 *
 * Primary may sleep / go down on Render free. Fallback is used automatically
 * when the primary health check or request fails (see auth.js).
 */
window.JARCADE_API_URL = 'https://jarcade-api.145-241-223-113.nip.io/api';
window.JARCADE_API_FALLBACK_URL = 'https://jarcade-backend.onrender.com/api';

// Public CDN only (no secrets). Leave empty until cdn.jarcade.com is live.
window.JARCADE_R2_PUBLIC_URL = '';

// Supabase project URL — used to start Google/GitHub OAuth (secrets stay in Supabase dashboard).
window.JARCADE_SUPABASE_URL = 'https://azcprgisbnudnajkbqvs.supabase.co';
