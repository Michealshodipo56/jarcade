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

// Public Neon Auth endpoint. A session-only preview is available at ?neon=1;
// ?neon=0 returns to the existing flow. The default remains off until the
// verified signup, recovery, admin, and existing-account flows pass live tests.
window.JARCADE_NEON_AUTH_URL = 'https://ep-shy-pond-be2owqrb.neonauth.c-9.us-east-2.aws.neon.tech/neondb/auth';
window.JARCADE_USE_NEON_AUTH = (() => {
  const choice = new URLSearchParams(window.location.search).get('neon');
  try {
    if (choice === '1') sessionStorage.setItem('jarcadeNeonPreview', '1');
    if (choice === '0') sessionStorage.removeItem('jarcadeNeonPreview');
    return choice === '1' || (choice !== '0' && sessionStorage.getItem('jarcadeNeonPreview') === '1');
  } catch {
    return choice === '1';
  }
})();
