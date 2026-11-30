import { createAuthClient } from '@neon/auth';

let client;
function getClient() {
  const url = window.JARCADE_NEON_AUTH_URL;
  if (!url) throw new Error('Neon Auth is not configured.');
  if (!client) client = createAuthClient(url);
  return client;
}

function unwrap(result, fallback) {
  if (result?.error) throw new Error(result.error.message || fallback);
  return result?.data;
}

window.JarcadeNeonAuth = {
  async signup({ email, password, name }) {
    return unwrap(await getClient().signUp.email({ email, password, name }), 'Could not create account.');
  },
  async login({ email, password }) {
    return unwrap(await getClient().signIn.email({ email, password }), 'Invalid email or password.');
  },
  async token() {
    const data = unwrap(await getClient().token(), 'Could not verify Neon session.');
    if (!data?.token) throw new Error('Neon session token was not returned.');
    return data.token;
  },
  async logout() {
    unwrap(await getClient().signOut(), 'Could not sign out of Neon Auth.');
  },
};
