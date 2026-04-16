// ─── Auth Modal: Bottom-sheet sign-up/login that any page can use ───
// Usage: requireAuth(() => { /* runs after auth */ });

(function () {
  var _pendingCallback = null;
  var _authMode = 'signup';

  // ── Inject CSS ──
  var style = document.createElement('style');
  style.textContent = `
    #authModalOverlay {
      position: fixed; inset: 0; z-index: 200;
      background: rgba(0,0,0,0.65); backdrop-filter: blur(6px);
      opacity: 0; pointer-events: none; transition: opacity 0.3s ease;
    }
    #authModalOverlay.open { opacity: 1; pointer-events: all; }
    #authModalSheet {
      position: fixed; bottom: 0; left: 0; right: 0; z-index: 201;
      background: #151515; border-radius: 1.25rem 1.25rem 0 0;
      transform: translateY(100%); transition: transform 0.35s cubic-bezier(0.22,1,0.36,1);
      max-height: 88dvh; overflow-y: auto;
      -ms-overflow-style: none; scrollbar-width: none;
      border-top: 1px solid rgba(255,255,255,0.06);
    }
    #authModalSheet::-webkit-scrollbar { display: none; }
    #authModalOverlay.open ~ #authModalSheet { transform: translateY(0); }

    .am-input {
      width: 100% !important; background-color: rgba(255,255,255,0.05) !important;
      border: 1px solid rgba(255,255,255,0.07) !important; border-radius: 10px !important;
      padding: 13px 14px 13px 40px !important; font-size: 14px !important; color: #f0f0f0 !important;
      outline: none !important; font-family: Inter, sans-serif; transition: all 0.2s;
      -webkit-appearance: none;
    }
    .am-input::placeholder { color: rgba(255,255,255,0.2) !important; }
    .am-input:focus { border-color: rgba(255,87,51,0.45) !important; background-color: rgba(255,87,51,0.04) !important; --tw-ring-shadow: none !important; }

    .am-icon { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); font-size: 17px; color: rgba(255,255,255,0.15); pointer-events: none; }

    .am-tab { flex: 1; padding: 9px; border-radius: 9px; font-size: 11px; font-weight: 700;
      letter-spacing: 0.08em; text-transform: uppercase; cursor: pointer; border: none;
      font-family: Manrope, sans-serif; transition: all 0.2s; }
    .am-tab.active { background: #ff5733; color: white; box-shadow: 0 4px 16px rgba(255,87,51,0.25); }
    .am-tab.inactive { background: transparent; color: rgba(255,255,255,0.2); }

    .am-cta { width: 100%; padding: 14px; border-radius: 11px; border: none; background: #ff5733;
      color: white; font-family: Manrope, sans-serif; font-weight: 700; font-size: 12px;
      letter-spacing: 0.1em; text-transform: uppercase; cursor: pointer; transition: all 0.15s;
      box-shadow: 0 4px 20px rgba(255,87,51,0.25);
      display: flex; align-items: center; justify-content: center; gap: 8px; }
    .am-cta:active { transform: scale(0.98); }

    .am-social { flex: 1; display: flex; align-items: center; justify-content: center; gap: 7px;
      padding: 11px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.06);
      background: rgba(255,255,255,0.03); cursor: pointer; transition: all 0.15s;
      font-size: 12px; font-weight: 600; color: rgba(255,255,255,0.5); font-family: Inter, sans-serif; }
    .am-social:active { transform: scale(0.97); background: rgba(255,255,255,0.06); }

    .am-or { display: flex; align-items: center; gap: 10px; font-size: 9px; text-transform: uppercase;
      letter-spacing: 0.15em; color: rgba(255,255,255,0.1); margin: 14px 0; }
    .am-or::before, .am-or::after { content: ''; flex: 1; height: 1px; background: rgba(255,255,255,0.05); }

    .am-error { color: #ff6b6b; font-size: 12px; font-weight: 500; text-align: center; padding: 4px 0; display: none; }

    .am-spinner { width: 18px; height: 18px; border: 2px solid rgba(255,255,255,0.25); border-top-color: white;
      border-radius: 50%; animation: amSpin 0.6s linear infinite; display: none; }
    @keyframes amSpin { to { transform: rotate(360deg); } }
  `;
  document.head.appendChild(style);

  // ── Inject HTML ──
  var wrapper = document.createElement('div');
  wrapper.innerHTML = `
    <div id="authModalOverlay" onclick="closeAuthModal()"></div>
    <div id="authModalSheet">
      <!-- Branded Header -->
      <div style="position:relative; padding:28px 22px 20px; text-align:center; overflow:hidden;">
        <!-- Gradient glow behind logo -->
        <div style="position:absolute; top:-30px; left:50%; transform:translateX(-50%); width:200px; height:120px; background:radial-gradient(circle, rgba(255,87,51,0.2) 0%, transparent 70%); pointer-events:none;"></div>
        <!-- Handle -->
        <div style="width:36px;height:4px;border-radius:2px;background:rgba(255,255,255,0.15);margin:0 auto 20px;"></div>
        <!-- Logo mark -->
        <div style="width:48px;height:48px;border-radius:14px;background:linear-gradient(135deg,#ff5733,#ff8c42);margin:0 auto 14px;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 32px rgba(255,87,51,0.3);">
          <span class="material-symbols-outlined" style="font-size:24px;color:white;font-variation-settings:'FILL' 1;">home_work</span>
        </div>
        <p id="amTitle" style="font-family:Manrope,sans-serif;font-weight:800;font-size:22px;color:white;margin-bottom:6px;letter-spacing:-0.3px;">Create an account</p>
        <p id="amSubtitle" style="font-size:13px;color:rgba(255,255,255,0.35);margin-bottom:0;line-height:1.4;">Join The Curator to discover your next home</p>
      </div>

      <div style="padding: 0 22px 28px;">
        <!-- Tabs -->
        <div style="display:flex;border-radius:12px;background:rgba(255,255,255,0.04);padding:3px;margin-bottom:14px;border:1px solid rgba(255,255,255,0.05);">
          <button class="am-tab active" id="amTabSignup" onclick="_amSetMode('signup')">Sign Up</button>
          <button class="am-tab inactive" id="amTabLogin" onclick="_amSetMode('login')">Log In</button>
        </div>

        <!-- Form -->
        <form id="amForm" onsubmit="_amSubmit(event)" style="display:flex;flex-direction:column;gap:10px;">
          <div style="position:relative;" id="amNameWrap">
            <span class="material-symbols-outlined am-icon">person</span>
            <input type="text" class="am-input" id="amName" placeholder="Full name" autocomplete="name"/>
          </div>
          <div style="position:relative;">
            <span class="material-symbols-outlined am-icon">mail</span>
            <input type="email" class="am-input" id="amEmail" placeholder="Email address" autocomplete="email" required/>
          </div>
          <div style="position:relative;">
            <span class="material-symbols-outlined am-icon">lock</span>
            <input type="password" class="am-input" id="amPassword" placeholder="Password" autocomplete="new-password" required/>
          </div>
          <div class="am-error" id="amError"></div>
          <button type="submit" class="am-cta" id="amSubmitBtn" style="margin-top:4px;">
            <span id="amSubmitText">Create Account</span>
            <div class="am-spinner" id="amSpinner"></div>
          </button>

          <!-- Divider -->
          <div class="am-or" style="margin:10px 0 6px;">or</div>

          <!-- Social buttons stacked -->
          <div style="display:flex;flex-direction:column;gap:8px;">
            <button type="button" class="am-social" onclick="_amSocial('google')" style="width:100%;padding:13px 16px;border-radius:11px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);">
              <svg width="16" height="16" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
              Continue with Google
            </button>
            <button type="button" class="am-social" onclick="_amSocial('apple')" style="width:100%;padding:13px 16px;border-radius:11px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/></svg>
              Continue with Apple
            </button>
            <button type="button" class="am-social" onclick="_amSocial('phone')" style="width:100%;padding:13px 16px;border-radius:11px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);">
              <span class="material-symbols-outlined" style="font-size:16px;color:rgba(255,255,255,0.5);">phone_iphone</span>
              Continue with Number
            </button>
          </div>
        </form>

        <p style="font-size:10px;color:rgba(255,255,255,0.12);text-align:center;line-height:1.6;margin-top:16px;">
          By continuing you agree to our <span style="color:rgba(255,255,255,0.25);cursor:pointer;text-decoration:underline;">Terms</span> & <span style="color:rgba(255,255,255,0.25);cursor:pointer;text-decoration:underline;">Privacy Policy</span>
        </p>
      </div>
    </div>
  `;
  document.body.appendChild(wrapper);

  // ── Internal functions ──

  window._amSetMode = function (mode) {
    _authMode = mode;
    document.getElementById('amTabSignup').className = mode === 'signup' ? 'am-tab active' : 'am-tab inactive';
    document.getElementById('amTabLogin').className = mode === 'login' ? 'am-tab active' : 'am-tab inactive';
    document.getElementById('amNameWrap').style.display = mode === 'signup' ? '' : 'none';
    document.getElementById('amSubmitText').textContent = mode === 'signup' ? 'Create Account' : 'Log In';
    document.getElementById('amTitle').textContent = mode === 'signup' ? 'Create an account' : 'Welcome back';
    document.getElementById('amSubtitle').textContent = mode === 'signup' ? 'to like, save & interact with listings' : 'Sign in to continue';
    document.getElementById('amPassword').autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
    document.getElementById('amError').style.display = 'none';
  };

  window._amSubmit = async function (e) {
    e.preventDefault();
    var errEl = document.getElementById('amError');
    errEl.style.display = 'none';

    var email = document.getElementById('amEmail').value.trim();
    var password = document.getElementById('amPassword').value;
    if (!email || !password) { errEl.textContent = 'Please fill in all fields'; errEl.style.display = ''; return; }

    document.getElementById('amSubmitText').style.display = 'none';
    document.getElementById('amSpinner').style.display = '';

    try {
      if (_authMode === 'signup') {
        var name = document.getElementById('amName').value.trim();
        if (!name) { throw new Error('Please enter your name'); }
        if (password.length < 6) { throw new Error('Password must be 6+ characters'); }
        await API.signup({ name: name, email: email, password: password, role: 'renter' });
      } else {
        await API.login({ email: email, password: password });
      }
      // Success
      closeAuthModal();
      if (_pendingCallback) {
        var cb = _pendingCallback;
        _pendingCallback = null;
        cb();
      }
    } catch (err) {
      errEl.textContent = err.message || 'Something went wrong';
      errEl.style.display = '';
    } finally {
      document.getElementById('amSubmitText').style.display = '';
      document.getElementById('amSpinner').style.display = 'none';
    }
  };

  window._amSocial = async function (provider) {
    var name = provider === 'google' ? 'Google User' : 'Apple User';
    var email = name.toLowerCase().replace(' ', '') + '@email.com';
    try {
      await API.signup({ name: name, email: email, password: 'social_' + provider + '_123', role: 'renter' });
    } catch (e) {
      try { await API.login({ email: email, password: 'social_' + provider + '_123' }); } catch (e2) {}
    }
    closeAuthModal();
    if (_pendingCallback) {
      var cb = _pendingCallback;
      _pendingCallback = null;
      cb();
    }
  };

  // ── Public API ──

  window.openAuthModal = function (callback) {
    _pendingCallback = callback || null;
    _amSetMode('signup');
    document.getElementById('amName').value = '';
    document.getElementById('amEmail').value = '';
    document.getElementById('amPassword').value = '';
    document.getElementById('authModalOverlay').classList.add('open');
    document.body.style.overflow = 'hidden';
  };

  window.closeAuthModal = function () {
    document.getElementById('authModalOverlay').classList.remove('open');
    document.body.style.overflow = '';
    _pendingCallback = null;
  };

  window.requireAuth = function (callback) {
    if (localStorage.getItem('curator_auth')) {
      callback();
      return;
    }
    openAuthModal(callback);
  };

})();
