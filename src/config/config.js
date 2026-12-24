/**
 * JARCADE API — production config
 *
 * Temporary Hostless backend; original Oracle remains preserved for later recovery.
 */
window.JARCADE_API_URL = 'https://jarcade-fallback.hostless.app/api';
window.JARCADE_ORACLE_API_URL = 'https://jarcade-api.145-241-223-113.nip.io/api'; // Restore only after the primary is verified.
window.JARCADE_API_FALLBACK_URL = ''; // Do not send mixed sessions to an offline Oracle host.

// Public CDN only (no secrets). Leave empty until cdn.jarcade.com is live.
window.JARCADE_R2_PUBLIC_URL = '';

// Supabase project URL — used to start Google/GitHub OAuth (secrets stay in Supabase dashboard).
window.JARCADE_SUPABASE_URL = 'https://azcprgisbnudnajkbqvs.supabase.co';

// Public Neon Auth endpoint for the existing production database.
// ?neon=0 temporarily returns to the legacy sign-in flow.
window.JARCADE_NEON_AUTH_URL = 'https://ep-shy-pond-be2owqrb.neonauth.c-9.us-east-2.aws.neon.tech/neondb/auth';
window.JARCADE_USE_NEON_AUTH = (() => {
  const choice = new URLSearchParams(window.location.search).get('neon');
  try {
    if (choice === '1') sessionStorage.setItem('jarcadeNeonPreview', '1');
    if (choice === '0') sessionStorage.setItem('jarcadeNeonPreview', '0');
    return choice === '1' || (choice !== '0' && sessionStorage.getItem('jarcadeNeonPreview') !== '0');
  } catch {
    return choice !== '0';
  }
})();
