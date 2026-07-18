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
    JarcadeAuth.showAuthError('Google sign-in is coming soon. Use email and password for now.');
  };

  window.signInWithGitHub = function () {
    JarcadeAuth.showAuthError('GitHub sign-in is coming soon. Use email and password for now.');
  };

  /* ============================================================
     AUTH — login / signup
     ============================================================ */
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('elBtn');
      const login = document.getElementById('loginEmail').value.trim();
      const password = document.getElementById('loginPassword').value;

      if (!login || !password) {
        JarcadeAuth.showAuthError('Please enter your email and password.');
        return;
      }

      JarcadeAuth.setButtonLoading(btn, true, 'Signing in…');
      try {
        await JarcadeAuth.login({ email: login, password });
        JarcadeAuth.showAuthSuccess('Welcome back!');
        setTimeout(() => { window.location.href = 'dashboard.html'; }, 400);
      } catch (err) {
        JarcadeAuth.showAuthError(err.message);
      } finally {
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

      if (!username || !email || !password) {
        JarcadeAuth.showAuthError('Please fill in username, email, and password.');
        return;
      }

      if (password.length < 6) {
        JarcadeAuth.showAuthError('Password must be at least 6 characters.');
        return;
      }

      JarcadeAuth.setButtonLoading(btn, true, 'Creating…');
      try {
        await JarcadeAuth.signup({ email, password, confirmPassword: password });
        JarcadeAuth.showAuthSuccess('Account created! Welcome to JARCADE.');
        setTimeout(() => { window.location.href = 'dashboard.html'; }, 400);
      } catch (err) {
        JarcadeAuth.showAuthError(err.message);
      } finally {
        JarcadeAuth.setButtonLoading(btn, false);
      }
    });
  }

  const forgotLink = document.getElementById('forgotLink');
  if (forgotLink) {
    forgotLink.addEventListener('click', async (e) => {
      e.preventDefault();
      const email = document.getElementById('loginEmail')?.value.trim();
      if (!email) {
        JarcadeAuth.showAuthError('Enter your email above, then tap Forgot password.');
        return;
      }
      try {
        await JarcadeAuth.forgotPassword(email);
        JarcadeAuth.showAuthSuccess('If that email exists, a reset link is on the way.');
      } catch (err) {
        JarcadeAuth.showAuthError(err.message);
      }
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
