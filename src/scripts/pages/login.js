/* ============================================================
   JARCADE LOGIN — login.js
   Login ↔ signup ↔ forgot-password + auth form handlers
   ============================================================ */

(function () {
  'use strict';

  const USERNAME_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{2,19}$/;
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const MIN_PASSWORD = window.JarcadeAuth?.MIN_PASSWORD_LENGTH || 6;

  const loginForm = document.getElementById('loginForm');
  const signupForm = document.getElementById('signupForm');
  const forgotForm = document.getElementById('forgotForm');
  const neonVerifyForm = document.getElementById('neonVerifyForm');
  const neonResetForm = document.getElementById('neonResetForm');
  const neonEnabled = window.JARCADE_USE_NEON_AUTH === true && !!window.JARCADE_NEON_AUTH_URL;
  const tabLogin = document.getElementById('tabLogin');
  const tabSignup = document.getElementById('tabSignup');
  const authHeading = document.getElementById('authHeading');
  const authSub = document.getElementById('authSub');
  const switchPrompt = document.getElementById('switchPrompt');
  const switchBtn = document.getElementById('switchBtn');
  const migrationNote = document.getElementById('authMigrationNote');
  const socialRow = document.getElementById('neonSocialRow');
  if (socialRow) socialRow.hidden = !neonEnabled;

  let mode = 'login';
  let resetPoll = null;
  let pendingNeonEmail = '';
  const pendingEmailKey = 'jarcadeNeonPendingEmail';
  const pendingModeKey = 'jarcadeNeonPendingMode';

  if (neonEnabled) pendingNeonEmail = sessionStorage.getItem(pendingEmailKey) || '';

  function setPendingNeonEmail(email, purpose = 'verify') {
    pendingNeonEmail = email;
    sessionStorage.setItem(pendingEmailKey, email);
    sessionStorage.setItem(pendingModeKey, purpose);
  }

  function stopResetPoll() {
    if (resetPoll) {
      clearInterval(resetPoll);
      resetPoll = null;
    }
  }

  function startResetPoll(pendingId) {
    stopResetPoll();
    if (!pendingId || !window.JarcadeAuth?.resetStatus) return;
    const continueBtn = document.getElementById('forgotContinue');
    const check = async () => {
      try {
        const data = await JarcadeAuth.resetStatus(pendingId);
        if (!data?.verified || !data.resetToken) return;
        stopResetPoll();
        if (continueBtn) {
          continueBtn.href = `reset-password.html?token=${encodeURIComponent(data.resetToken)}`;
          continueBtn.hidden = false;
        }
        JarcadeAuth.showAuthSuccess('Email verified. Continue to choose a new password.');
      } catch {
        /* keep waiting */
      }
    };
    check();
    resetPoll = setInterval(check, 2500);
  }

  function minPasswordMessage() {
    return `Password must be at least ${MIN_PASSWORD} characters.`;
  }

  function setMode(next) {
    mode = next;
    const isSignup = next === 'signup';
    const isForgot = next === 'forgot';
    const isVerify = next === 'verify';
    const isNeonReset = next === 'neon-reset';

    if (loginForm) {
      loginForm.classList.toggle('is-active', next === 'login');
      loginForm.hidden = next !== 'login';
    }
    if (signupForm) {
      signupForm.classList.toggle('is-active', isSignup);
      signupForm.hidden = !isSignup;
    }
    if (forgotForm) {
      forgotForm.classList.toggle('is-active', isForgot);
      forgotForm.hidden = !isForgot;
    }
    if (neonVerifyForm) { neonVerifyForm.classList.toggle('is-active', isVerify); neonVerifyForm.hidden = !isVerify; }
    if (neonResetForm) { neonResetForm.classList.toggle('is-active', isNeonReset); neonResetForm.hidden = !isNeonReset; }

    tabLogin?.classList.toggle('is-active', next === 'login' || isForgot);
    tabSignup?.classList.toggle('is-active', isSignup);
    tabLogin?.setAttribute('aria-selected', String(next === 'login' || isForgot));
    tabSignup?.setAttribute('aria-selected', String(isSignup));

    if (migrationNote) migrationNote.hidden = neonEnabled || isForgot || isVerify || isNeonReset;

    if (authHeading) {
      authHeading.textContent = isSignup
        ? 'Create an account'
        : isVerify ? 'Verify your email'
        : isNeonReset ? 'Choose a new password'
        : isForgot
          ? 'Reset password'
          : 'Welcome back';
    }
    if (authSub) {
      authSub.textContent = isSignup
        ? 'Enter your details to join JARCADE.'
        : isVerify ? `Enter the code sent to ${pendingNeonEmail}.`
        : isNeonReset ? `Enter the reset code sent to ${pendingNeonEmail}.`
        : isForgot
          ? neonEnabled ? 'We’ll email you a password reset code.' : 'We’ll email you a link. Tap Verify email to choose a new password.'
          : 'Sign in to continue playing.';
    }

    if (switchPrompt) {
      switchPrompt.textContent = isVerify || isNeonReset ? 'Need to start over?'
        : isSignup
        ? 'Already have an account?'
        : isForgot
          ? 'Remembered your password?'
          : "Don't have an account?";
    }
    if (switchBtn) {
      switchBtn.textContent = isSignup || isForgot || isVerify || isNeonReset ? 'Login' : 'Sign up';
      switchBtn.onclick = isSignup || isForgot || isVerify || isNeonReset ? window.switchToLogin : window.switchToSignup;
    }

    document.title = isVerify ? 'JARCADE — Verify Email'
      : isNeonReset ? 'JARCADE — Reset Password'
      : isSignup
      ? 'JARCADE — Sign Up'
      : isForgot
        ? 'JARCADE — Reset Password'
        : 'JARCADE — Sign In';

    JarcadeAuth?.clearAuthBanner?.();
    if (next !== 'forgot') {
      stopResetPoll();
      const continueBtn = document.getElementById('forgotContinue');
      if (continueBtn) continueBtn.hidden = true;
    }
  }

  window.switchToSignup = function () {
    if (mode === 'signup') return;
    setMode('signup');
  };

  window.switchToLogin = function () {
    if (mode === 'login') return;
    setMode('login');
  };

  window.switchToForgot = function () {
    setMode('forgot');
    const fromLogin = document.getElementById('loginEmail')?.value.trim() || '';
    const forgotEmail = document.getElementById('forgotEmail');
    if (forgotEmail && !forgotEmail.value && fromLogin.includes('@')) {
      forgotEmail.value = fromLogin;
    }
    forgotEmail?.focus();
  };

  if (switchBtn) {
    switchBtn.onclick = window.switchToSignup;
  }

  socialRow?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-neon-provider]');
    if (!button || button.disabled) return;
    JarcadeAuth.clearAuthBanner?.();
    JarcadeAuth.setButtonLoading(button, true, 'Connecting…');
    try {
      await JarcadeAuth.startNeonSocialSignIn(button.dataset.neonProvider);
    } catch (error) {
      JarcadeAuth.showAuthError(error.message || 'Could not start sign-in.');
      JarcadeAuth.setButtonLoading(button, false);
    }
  });

  function goToDashboard(message) {
    JarcadeAuth.redirectAfterAuth(message);
  }

  if (loginForm) {
    const remembered = window.JarcadeUI?.getRememberedLoginEmail?.();
    if (remembered) {
      const emailInput = document.getElementById('loginEmail');
      const remember = document.getElementById('rememberMe');
      if (emailInput && !emailInput.value) emailInput.value = remembered;
      if (remember) remember.checked = true;
    }

    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('elBtn');
      const email = document.getElementById('loginEmail').value.trim();
      const password = document.getElementById('loginPassword').value;
      const remember = document.getElementById('rememberMe')?.checked;

      JarcadeAuth.clearAuthBanner?.();

      if (!email || !password) {
        JarcadeAuth.showAuthError('Enter your email or username and password.');
        return;
      }

      JarcadeAuth.setButtonLoading(btn, true, 'Signing in…');
      try {
        await JarcadeAuth.login({ email, password });
        if (remember) window.JarcadeUI?.rememberLoginEmail?.(email);
        else window.JarcadeUI?.clearRememberedLoginEmail?.();
        goToDashboard('Welcome back!');
      } catch (err) {
        if (neonEnabled && (err.code === 'EMAIL_NOT_VERIFIED' || /email.*verif/i.test(err.message))) {
          setPendingNeonEmail(email);
          setMode('verify');
          JarcadeAuth.showAuthError('Verify your email with the code we sent. You can request a new code below.');
        } else {
        JarcadeAuth.showAuthError(err.message || 'Could not sign in.');
        }
        JarcadeAuth.setButtonLoading(btn, false);
      }
    });
  }

  if (signupForm) {
    signupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('signupBtn');
      const username = document.getElementById('signupUsername').value.trim();
      const email = document.getElementById('signupEmail').value.trim();
      const password = document.getElementById('signupPassword').value;
      const confirmPassword = document.getElementById('signupConfirm')?.value || '';

      JarcadeAuth.clearAuthBanner?.();

      if (!username) {
        JarcadeAuth.showAuthError('Choose a username.');
        return;
      }
      if (!USERNAME_PATTERN.test(username)) {
        JarcadeAuth.showAuthError('Username must be 3–20 letters, numbers, underscores, or hyphens.');
        return;
      }
      if (!email) {
        JarcadeAuth.showAuthError('Email and password are required.');
        return;
      }
      if (!EMAIL_PATTERN.test(email)) {
        JarcadeAuth.showAuthError('Enter a valid email address.');
        return;
      }
      if (!password) {
        JarcadeAuth.showAuthError('Email and password are required.');
        return;
      }
      if (password.length < MIN_PASSWORD) {
        JarcadeAuth.showAuthError(minPasswordMessage());
        return;
      }
      if (password !== confirmPassword) {
        JarcadeAuth.showAuthError('Passwords do not match.');
        return;
      }

      JarcadeAuth.setButtonLoading(btn, true, 'Creating account…');
      try {
        const result = await JarcadeAuth.signup({
          email,
          password,
          confirmPassword,
          username,
          display: username,
        });
        if (result?.pendingVerification) {
          setPendingNeonEmail(result.email);
          setMode('verify');
          JarcadeAuth.showAuthSuccess('We sent a verification code to your email.');
          document.getElementById('neonVerifyCode')?.focus();
        } else {
          goToDashboard('Account created! Welcome to JARCADE.');
        }
      } catch (err) {
        JarcadeAuth.showAuthError(err.message || 'Could not create account.');
        JarcadeAuth.setButtonLoading(btn, false);
      }
    });
  }

  neonVerifyForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('neonVerifyBtn');
    const otp = document.getElementById('neonVerifyCode')?.value.trim() || '';
    if (!pendingNeonEmail || !otp) return JarcadeAuth.showAuthError('Enter the verification code.');
    JarcadeAuth.setButtonLoading(btn, true, 'Verifying…');
    try {
      await JarcadeAuth.verifyNeonEmail({ email: pendingNeonEmail, otp });
      sessionStorage.removeItem(pendingEmailKey);
      sessionStorage.removeItem(pendingModeKey);
      goToDashboard('Email verified! Welcome to JARCADE.');
    } catch (err) {
      JarcadeAuth.showAuthError(err.message || 'Could not verify email.');
      JarcadeAuth.setButtonLoading(btn, false);
    }
  });

  document.getElementById('neonResendBtn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    JarcadeAuth.setButtonLoading(btn, true, 'Sending…');
    try {
      await JarcadeAuth.resendNeonVerification(pendingNeonEmail);
      JarcadeAuth.showAuthSuccess('A new verification code is on its way.');
    } catch (err) { JarcadeAuth.showAuthError(err.message || 'Could not resend the code.'); }
    finally { JarcadeAuth.setButtonLoading(btn, false); }
  });

  neonResetForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('neonResetBtn');
    const otp = document.getElementById('neonResetCode')?.value.trim() || '';
    const password = document.getElementById('neonResetPassword')?.value || '';
    const confirmPassword = document.getElementById('neonResetConfirm')?.value || '';
    if (!otp || password.length < MIN_PASSWORD) return JarcadeAuth.showAuthError('Enter the code and a valid new password.');
    JarcadeAuth.setButtonLoading(btn, true, 'Updating…');
    try {
      await JarcadeAuth.resetNeonPassword({ email: pendingNeonEmail, otp, password, confirmPassword });
      sessionStorage.removeItem(pendingEmailKey);
      sessionStorage.removeItem(pendingModeKey);
      setMode('login');
      JarcadeAuth.showAuthSuccess('Password updated. Sign in with your new password.');
    } catch (err) {
      JarcadeAuth.showAuthError(err.message || 'Could not reset password.');
    } finally { JarcadeAuth.setButtonLoading(btn, false); }
  });

  const forgotLink = document.getElementById('forgotLink');
  if (forgotLink) {
    forgotLink.addEventListener('click', (e) => {
      e.preventDefault();
      window.switchToForgot();
    });
  }

  if (forgotForm) {
    forgotForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('forgotBtn');
      const continueBtn = document.getElementById('forgotContinue');
      const email = document.getElementById('forgotEmail')?.value.trim() || '';

      JarcadeAuth.clearAuthBanner?.();
      if (continueBtn) continueBtn.hidden = true;

      if (!email || !EMAIL_PATTERN.test(email)) {
        JarcadeAuth.showAuthError('Enter a valid email address.');
        return;
      }

      JarcadeAuth.setButtonLoading(btn, true, 'Sending…');
      try {
        const data = await JarcadeAuth.forgotPassword(email);
        if (data.neonOtp) {
          setPendingNeonEmail(email, 'neon-reset');
          setMode('neon-reset');
          JarcadeAuth.showAuthSuccess(data.message);
          document.getElementById('neonResetCode')?.focus();
          return;
        }
        JarcadeAuth.showAuthSuccess(
          data.message ||
            'Check your email and tap Verify email to choose a new password.'
        );
        if (data.verifyUrl && continueBtn) {
          continueBtn.href = data.verifyUrl;
          continueBtn.hidden = false;
          continueBtn.textContent = 'Verify Email Now →';
        }
        if (data.pendingId) startResetPoll(data.pendingId);
      } catch (err) {
        JarcadeAuth.showAuthError(err.message || 'Could not start password reset.');
      } finally {
        JarcadeAuth.setButtonLoading(btn, false);
      }
    });
  }

  window.togglePassword = function (inputId, btn) {
    const input = document.getElementById(inputId);
    const icon = btn.querySelector('i');
    if (!input || !icon) return;
    if (input.type === 'password') {
      input.type = 'text';
      icon.className = 'fa-regular fa-eye-slash';
    } else {
      input.type = 'password';
      icon.className = 'fa-regular fa-eye';
    }
  };

  const params = new URLSearchParams(window.location.search);
  if (neonEnabled && params.get('oauth_return') === '1') {
    const clean = new URL(window.location.href);
    clean.searchParams.delete('oauth_return');
    clean.searchParams.delete('error');
    clean.searchParams.delete('error_description');
    history.replaceState({}, '', clean.pathname + clean.search);
    const error = params.get('error_description') || params.get('error');
    if (error) JarcadeAuth.showAuthError(error.replace(/\+/g, ' '));
    else JarcadeAuth.completeNeonSocialSignIn().then(() => goToDashboard('Welcome back!'))
      .catch((cause) => JarcadeAuth.showAuthError(cause.message || 'Could not complete sign-in.'));
  }
  const startSignup = params.get('signup') === '1' || params.get('mode') === 'signup';
  const startForgot = params.get('forgot') === '1' || params.get('mode') === 'forgot';
  setMode(neonEnabled && pendingNeonEmail && !startForgot && !startSignup ? sessionStorage.getItem(pendingModeKey) || 'verify'
    : startForgot ? 'forgot' : startSignup ? 'signup' : 'login');
}());
