(function () {
  'use strict';

  const MIN_PASSWORD = window.JarcadeAuth?.MIN_PASSWORD_LENGTH || 6;
  const params = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(String(window.location.hash || '').replace(/^#/, ''));
  const token = params.get('token') || hash.get('token');

  const form = document.getElementById('resetForm');
  const btn = document.getElementById('resetBtn');

  if (!token) {
    JarcadeAuth.showAuthError('This reset link is invalid or missing.');
    if (form) form.style.display = 'none';
    return;
  }

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const password = document.getElementById('resetPassword')?.value || '';
    const confirmPassword = document.getElementById('resetConfirm')?.value || '';

    JarcadeAuth.clearAuthBanner?.();

    if (password.length < MIN_PASSWORD) {
      JarcadeAuth.showAuthError(`Password must be at least ${MIN_PASSWORD} characters.`);
      return;
    }
    if (password !== confirmPassword) {
      JarcadeAuth.showAuthError('Passwords do not match.');
      return;
    }

    JarcadeAuth.setButtonLoading(btn, true, 'Updating…');
    try {
      await JarcadeAuth.resetPassword({ token, password, confirmPassword });
      JarcadeAuth.showAuthSuccess('Password updated! You can sign in now.');
      setTimeout(() => {
        if (window.JarcadeUI?.navigateWithLoader) {
          JarcadeUI.navigateWithLoader('login.html', 'Opening login…');
        } else {
          window.location.href = 'login.html';
        }
      }, 700);
    } catch (err) {
      JarcadeAuth.showAuthError(err.message || 'Could not reset password.');
      JarcadeAuth.setButtonLoading(btn, false);
    }
  });
})();
