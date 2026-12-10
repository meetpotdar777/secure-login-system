let mode = 'login';

const alertBox = document.getElementById('alert');
const authSection = document.getElementById('auth-section');
const twofaLoginSection = document.getElementById('twofa-login-section');
const dashboardSection = document.getElementById('dashboard-section');

const tabLogin = document.getElementById('tab-login');
const tabRegister = document.getElementById('tab-register');
const authSubmit = document.getElementById('auth-submit');

function showAlert(message, type = 'error') {
  alertBox.textContent = message;
  alertBox.className = `alert ${type}`;
}

function clearAlert() {
  alertBox.className = 'alert hidden';
}

function setMode(newMode) {
  mode = newMode;
  clearAlert();
  tabLogin.classList.toggle('active', mode === 'login');
  tabRegister.classList.toggle('active', mode === 'register');
  authSubmit.textContent = mode === 'login' ? 'Sign In' : 'Create Account';
}

tabLogin.addEventListener('click', () => setMode('login'));
tabRegister.addEventListener('click', () => setMode('register'));

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

// Check if already logged in on page load
async function checkSession() {
  try {
    const { user } = await api('/api/me');
    renderDashboard(user);
  } catch {
    showAuthView();
  }
}

function showAuthView() {
  authSection.classList.remove('hidden');
  twofaLoginSection.classList.add('hidden');
  dashboardSection.classList.add('hidden');
}

function renderDashboard(user) {
  authSection.classList.add('hidden');
  twofaLoginSection.classList.add('hidden');
  dashboardSection.classList.remove('hidden');
  document.getElementById('twofa-setup-box').classList.add('hidden');

  document.getElementById('user-email').textContent = user.email;
  const badge = document.getElementById('twofa-badge');
  const setupBtn = document.getElementById('setup-2fa-btn');
  const disableBtn = document.getElementById('disable-2fa-btn');

  if (user.twofa_enabled) {
    badge.textContent = 'Enabled';
    badge.className = 'badge on';
    setupBtn.classList.add('hidden');
    disableBtn.classList.remove('hidden');
  } else {
    badge.textContent = 'Disabled';
    badge.className = 'badge off';
    setupBtn.classList.remove('hidden');
    disableBtn.classList.add('hidden');
  }
}

// Login / Register Submit
document.getElementById('auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAlert();

  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;
  const endpoint = mode === 'login' ? '/api/login' : '/api/register';

  try {
    const data = await api(endpoint, {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });

    if (data.requires2FA) {
      authSection.classList.add('hidden');
      twofaLoginSection.classList.remove('hidden');
      showAlert(data.message, 'success');
      return;
    }

    e.target.reset();
    await checkSession();
  } catch (err) {
    showAlert(err.message);
  }
});

// Verify 2FA during Login
document.getElementById('twofa-login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAlert();
  const token = document.getElementById('login-otp').value.trim();

  try {
    await api('/api/login/2fa', {
      method: 'POST',
      body: JSON.stringify({ token })
    });
    e.target.reset();
    await checkSession();
  } catch (err) {
    showAlert(err.message);
  }
});

document.getElementById('cancel-2fa-login').addEventListener('click', () => {
  clearAlert();
  showAuthView();
});

// Setup 2FA QR Code
document.getElementById('setup-2fa-btn').addEventListener('click', async () => {
  clearAlert();
  try {
    const data = await api('/api/2fa/setup', { method: 'POST' });
    document.getElementById('qr-image').src = data.qrCode;
    document.getElementById('manual-key').textContent = data.manualKey;
    document.getElementById('twofa-setup-box').classList.remove('hidden');
  } catch (err) {
    showAlert(err.message);
  }
});

// Confirm & Enable 2FA
document.getElementById('enable-2fa-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAlert();
  const token = document.getElementById('setup-otp').value.trim();

  try {
    const data = await api('/api/2fa/enable', {
      method: 'POST',
      body: JSON.stringify({ token })
    });
    e.target.reset();
    showAlert(data.message, 'success');
    await checkSession();
  } catch (err) {
    showAlert(err.message);
  }
});

// Disable 2FA
document.getElementById('disable-2fa-btn').addEventListener('click', async () => {
  clearAlert();
  try {
    const data = await api('/api/2fa/disable', { method: 'POST' });
    showAlert(data.message, 'success');
    await checkSession();
  } catch (err) {
    showAlert(err.message);
  }
});

// Logout
document.getElementById('logout-btn').addEventListener('click', async () => {
  clearAlert();
  try {
    await api('/api/logout', { method: 'POST' });
    showAuthView();
    showAlert('Logged out successfully', 'success');
  } catch (err) {
    showAlert(err.message);
  }
});

checkSession();