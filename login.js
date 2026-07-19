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

  // Wire switchBtn after functions exist
  if (switchBtn) {
    switchBtn.onclick = window.switchToSignup;
  }

  window.signInWithGoogle = function () {
    enterAsSignedIn({ email: 'google@jarcade.local', username: 'Google Player' });
  };

  window.signInWithGitHub = function () {
    enterAsSignedIn({ email: 'github@jarcade.local', username: 'GitHub Player' });
  };

  /* ============================================================
     AUTH — temporary mock sign-in (real API later)
     ============================================================ */
  async function enterAsSignedIn({ email, username } = {}, btn, successMsg) {
    JarcadeAuth.setButtonLoading(btn, true, 'Entering…');
    try {
      await JarcadeAuth.mockSignIn({ email, username });
      JarcadeAuth.showAuthSuccess(successMsg || 'Welcome!');
      setTimeout(() => { window.location.href = 'dashboard.html'; }, 350);
    } catch (err) {
      JarcadeAuth.showAuthError(err.message || 'Could not sign in.');
      JarcadeAuth.setButtonLoading(btn, false);
    }
  }

  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('elBtn');
      const login = document.getElementById('loginEmail').value.trim();
      await enterAsSignedIn(
        { email: login || 'player@jarcade.local', username: login || 'Player' },
        btn,
        'Welcome back!'
      );
    });
  }

  if (signupForm) {
    signupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('signupBtn');
      const username = document.getElementById('signupUsername').value.trim();
      const email = document.getElementById('signupEmail').value.trim();
      await enterAsSignedIn(
        {
          email: email || `${(username || 'player').toLowerCase()}@jarcade.local`,
          username: username || email?.split('@')[0] || 'Player',
        },
        btn,
        'Account created! Welcome to JARCADE.'
      );
    });
  }

  const forgotLink = document.getElementById('forgotLink');
  if (forgotLink) {
    forgotLink.addEventListener('click', (e) => {
      e.preventDefault();
      JarcadeAuth.showAuthSuccess('Password reset will be available once auth is connected.');
    });
  }

  /* ============================================================
     PASSWORD TOGGLE
     ============================================================ */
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
