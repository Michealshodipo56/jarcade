/* ============================================================
   JARCADE LOGIN — login.js
   Login ↔ signup toggle + auth form handlers
   ============================================================ */

(function () {
  'use strict';

  const loginForm = document.getElementById('loginForm');
  const signupForm = document.getElementById('signupForm');
  const tabLogin = document.getElementById('tabLogin');
  const tabSignup = document.getElementById('tabSignup');
  const authHeading = document.getElementById('authHeading');
  const authSub = document.getElementById('authSub');
  const switchPrompt = document.getElementById('switchPrompt');
  const switchBtn = document.getElementById('switchBtn');

  let isSignup = false;

  function setMode(signup) {
    isSignup = signup;

    if (loginForm) {
      loginForm.classList.toggle('is-active', !signup);
      loginForm.hidden = signup;
    }
    if (signupForm) {
      signupForm.classList.toggle('is-active', signup);
      signupForm.hidden = !signup;
    }

    tabLogin?.classList.toggle('is-active', !signup);
    tabSignup?.classList.toggle('is-active', signup);
    tabLogin?.setAttribute('aria-selected', String(!signup));
    tabSignup?.setAttribute('aria-selected', String(signup));

    if (authHeading) {
      authHeading.textContent = signup ? 'Create an account' : 'Welcome back';
    }
    if (authSub) {
      authSub.textContent = signup
        ? 'Enter your details to join JARCADE.'
        : 'Sign in to continue playing.';
    }

    if (switchPrompt) {
      switchPrompt.textContent = signup
        ? 'Already have an account?'
        : "Don't have an account?";
    }
    if (switchBtn) {
      switchBtn.textContent = signup ? 'Login' : 'Sign up';
      switchBtn.onclick = signup ? window.switchToLogin : window.switchToSignup;
    }

    document.title = signup ? 'JARCADE — Sign Up' : 'JARCADE — Sign In';
  }

  window.switchToSignup = function () {
    if (isSignup) return;
    setMode(true);
  };

  window.switchToLogin = function () {
    if (!isSignup) return;
    setMode(false);
  };

  if (switchBtn) {
    switchBtn.onclick = window.switchToSignup;
  }

  function goToDashboard(message) {
    JarcadeAuth.showAuthSuccess(message);
    setTimeout(() => { window.location.href = 'dashboard.html'; }, 350);
  }

  window.signInWithGoogle = function () {
    const btn = document.querySelector('.social-btn[aria-label="Continue with Google"]');
    JarcadeAuth.setButtonLoading(btn, true, 'Redirecting…');
    window.location.href = JarcadeAuth.oauthStartUrl('google');
  };

  window.signInWithGitHub = function () {
    const btn = document.querySelector('.social-btn[aria-label="Continue with GitHub"]');
    JarcadeAuth.setButtonLoading(btn, true, 'Redirecting…');
    window.location.href = JarcadeAuth.oauthStartUrl('github');
  };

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

      if (!email || !password) {
        JarcadeAuth.showAuthError('Enter your email and password.');
        return;
      }

      JarcadeAuth.setButtonLoading(btn, true, 'Signing in…');
      try {
        await JarcadeAuth.login({ email, password });
        if (remember) window.JarcadeUI?.rememberLoginEmail?.(email);
        else window.JarcadeUI?.clearRememberedLoginEmail?.();
        goToDashboard('Welcome back!');
      } catch (err) {
        JarcadeAuth.showAuthError(err.message || 'Could not sign in.');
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
      const confirmPassword = document.getElementById('signupConfirm')?.value || password;

      if (!email || !password) {
        JarcadeAuth.showAuthError('Email and password are required.');
        return;
      }
      if (password.length < 6) {
        JarcadeAuth.showAuthError('Password must be at least 6 characters.');
        return;
      }
      if (document.getElementById('signupConfirm') && password !== confirmPassword) {
        JarcadeAuth.showAuthError('Passwords do not match.');
        return;
      }

      JarcadeAuth.setButtonLoading(btn, true, 'Creating account…');
      try {
        await JarcadeAuth.signup({
          email,
          password,
          confirmPassword,
          username,
          display: username,
        });
        goToDashboard('Account created! Welcome to JARCADE.');
      } catch (err) {
        JarcadeAuth.showAuthError(err.message || 'Could not create account.');
        JarcadeAuth.setButtonLoading(btn, false);
      }
    });
  }

  const forgotLink = document.getElementById('forgotLink');
  if (forgotLink) {
    forgotLink.addEventListener('click', async (e) => {
      e.preventDefault();
      let email = document.getElementById('loginEmail')?.value.trim() || '';
      if (!email) {
        email = window.prompt('Enter the email for your JARCADE account:') || '';
        email = email.trim();
      }
      if (!email) {
        JarcadeAuth.showAuthError('Enter your email to reset your password.');
        return;
      }
      try {
        const data = await JarcadeAuth.forgotPassword(email);
        JarcadeAuth.showAuthSuccess(data.message || 'Check your email for reset instructions.');
        if (data.resetUrl && window.confirm('Open the password reset page now?')) {
          window.location.href = data.resetUrl;
        }
      } catch (err) {
        JarcadeAuth.showAuthError(err.message || 'Could not start password reset.');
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

  setMode(false);
}());
