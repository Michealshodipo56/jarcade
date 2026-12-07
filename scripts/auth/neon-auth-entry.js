import { createAuthClient } from '@neon/auth';

let client;
function getClient() {
  const url = window.JARCADE_NEON_AUTH_URL;
  if (!url) throw new Error('Neon Auth is not configured.');
  if (!client) client = createAuthClient(url);
  return client;
}

function unwrap(result, fallback) {
  if (result?.error) {
    const error = new Error(result.error.message || fallback);
    error.code = result.error.code;
    throw error;
  }
  return result?.data;
}

window.JarcadeNeonAuth = {
  async signup({ email, password, name }) {
    return unwrap(await getClient().signUp.email({ email, password, name }), 'Could not create account.');
  },
  async verifyEmail({ email, otp }) {
    return unwrap(await getClient().emailOtp.verifyEmail({ email, otp }), 'Invalid or expired verification code.');
  },
  async resendVerification(email) {
    return unwrap(await getClient().emailOtp.sendVerificationOtp({ email, type: 'email-verification' }), 'Could not resend the code.');
  },
  async login({ email, password }) {
    return unwrap(await getClient().signIn.email({ email, password }), 'Invalid email or password.');
  },
  async signInSocial(provider, callbackURL) {
    return unwrap(await getClient().signIn.social({ provider, callbackURL }), 'Could not start social sign-in.');
  },
  async requestPasswordReset(email) {
    return unwrap(await getClient().forgetPassword.emailOtp({ email }), 'Could not send a reset code.');
  },
  async resetPasswordWithOtp({ email, otp, password }) {
    return unwrap(await getClient().emailOtp.resetPassword({ email, otp, password }), 'Could not reset password.');
  },
  async token() {
    // getSession redeems the one-time OAuth verifier and injects the signed JWT
    // into session.token when Neon returns its set-auth-jwt response header.
    const session = unwrap(await getClient().getSession(), 'Could not complete Neon sign-in.');
    const sessionToken = session?.session?.token;
    if (typeof sessionToken === 'string' && sessionToken.split('.').length === 3) return sessionToken;

    // The SDK may cache getSession for the /token endpoint. Force a fresh JWT
    // response if Neon did not supply one alongside the session.
    const data = unwrap(await getClient().$fetch('/token', {
      method: 'GET', headers: { 'X-Force-Fetch': '1' },
    }), 'Could not verify Neon session.');
    if (!data?.token) throw new Error('Neon session token was not returned.');
    return data.token;
  },
  async profile() {
    const session = unwrap(await getClient().getSession(), 'Could not load Neon profile.');
    return session?.user || null;
  },
  async logout() {
    unwrap(await getClient().signOut(), 'Could not sign out of Neon Auth.');
  },
};
