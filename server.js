require('dotenv').config();
const path = require('path');
const express = require('express');
const bcrypt = require('bcrypt');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const session = require('express-session');
const speakeasy = require('speakeasy');
const QRCode = require('qrcode');
const { runQuery, getOne } = require('./db');
const { validateAuth, validateToken } = require('./validation');

const app = express();
const PORT = process.env.PORT || 3000;
const SALT_ROUNDS = 12;

// Trust first reverse proxy (required on Render/cloud hosts for secure cookies & rate limiting)
app.set('trust proxy', 1);

// Security headers (allowing data: images so the 2FA QR code renders cleanly)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        scriptSrc: ["'self'"]
      }
    }
  })
);

app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Rate limiter for auth routes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again later.' }
});

// Session configuration
app.use(
  session({
    name: 'sid',
    secret: process.env.SESSION_SECRET || 'fallback_dev_secret_change_in_prod',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 1000 * 60 * 60 // 1 hour
    }
  })
);

function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  next();
}

// Register
app.post('/api/register', authLimiter, async (req, res, next) => {
  try {
    const { error, value } = validateAuth(req.body);
    if (error) {
      return res.status(400).json({ error: error.details.map((d) => d.message).join(', ') });
    }

    const existing = await getOne('SELECT id FROM users WHERE email = ?', [value.email]);
    if (existing) {
      return res.status(409).json({ error: 'Email is already registered' });
    }

    const passwordHash = await bcrypt.hash(value.password, SALT_ROUNDS);
    const created = await runQuery(
      'INSERT INTO users (email, password_hash) VALUES (?, ?)',
      [value.email, passwordHash]
    );

    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.userId = created.id;
      res.status(201).json({ message: 'Account created' });
    });
  } catch (err) {
    next(err);
  }
});

// Login (Step 1: Password check)
app.post('/api/login', authLimiter, async (req, res, next) => {
  try {
    const { error, value } = validateAuth(req.body);
    if (error) {
      return res.status(400).json({ error: 'Invalid email or password format' });
    }

    const user = await getOne(
      'SELECT id, email, password_hash, twofa_enabled FROM users WHERE email = ?',
      [value.email]
    );

    const passwordMatches = user
      ? await bcrypt.compare(value.password, user.password_hash)
      : false;

    if (!user || !passwordMatches) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    req.session.regenerate((err) => {
      if (err) return next(err);

      // Hold temporary pending state until 2FA code is verified
      if (user.twofa_enabled) {
        req.session.pending2faUserId = user.id;
        return res.json({ requires2FA: true, message: 'Enter your 6-digit authenticator code' });
      }

      req.session.userId = user.id;
      res.json({ requires2FA: false, message: 'Logged in successfully' });
    });
  } catch (err) {
    next(err);
  }
});

// Login (Step 2: 2FA OTP verification)
app.post('/api/login/2fa', authLimiter, async (req, res, next) => {
  try {
    const pendingUserId = req.session.pending2faUserId;
    if (!pendingUserId) {
      return res.status(401).json({ error: 'No pending 2FA session. Please log in again.' });
    }

    const { error, value } = validateToken(req.body);
    if (error) {
      return res.status(400).json({ error: 'Enter a valid 6-digit code' });
    }

    const user = await getOne(
      'SELECT id, twofa_secret, twofa_enabled FROM users WHERE id = ?',
      [pendingUserId]
    );

    if (!user || !user.twofa_enabled || !user.twofa_secret) {
      return res.status(400).json({ error: '2FA is not configured for this account' });
    }

    const verified = speakeasy.totp.verify({
      secret: user.twofa_secret,
      encoding: 'base32',
      token: value.token,
      window: 1
    });

    if (!verified) {
      return res.status(401).json({ error: 'Invalid 2FA code' });
    }

    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.userId = user.id;
      res.json({ message: '2FA verified. Logged in!' });
    });
  } catch (err) {
    next(err);
  }
});

// Generate 2FA secret & QR code
app.post('/api/2fa/setup', requireAuth, async (req, res, next) => {
  try {
    const user = await getOne('SELECT email FROM users WHERE id = ?', [req.session.userId]);
    const secret = speakeasy.generateSecret({
      name: `SecureLoginApp (${user.email})`,
      length: 20
    });

    req.session.temp2faSecret = secret.base32;
    const qrDataUrl = await QRCode.toDataURL(secret.otpauth_url);

    res.json({ qrCode: qrDataUrl, manualKey: secret.base32 });
  } catch (err) {
    next(err);
  }
});

// Enable 2FA after verifying first code
app.post('/api/2fa/enable', requireAuth, async (req, res, next) => {
  try {
    const tempSecret = req.session.temp2faSecret;
    if (!tempSecret) {
      return res.status(400).json({ error: 'Start 2FA setup first' });
    }

    const { error, value } = validateToken(req.body);
    if (error) {
      return res.status(400).json({ error: 'Enter a valid 6-digit code' });
    }

    const verified = speakeasy.totp.verify({
      secret: tempSecret,
      encoding: 'base32',
      token: value.token,
      window: 1
    });

    if (!verified) {
      return res.status(400).json({ error: 'Incorrect code. Please try again.' });
    }

    await runQuery(
      'UPDATE users SET twofa_secret = ?, twofa_enabled = 1 WHERE id = ?',
      [tempSecret, req.session.userId]
    );
    delete req.session.temp2faSecret;

    res.json({ message: 'Two-Factor Authentication enabled!' });
  } catch (err) {
    next(err);
  }
});

// Disable 2FA
app.post('/api/2fa/disable', requireAuth, async (req, res, next) => {
  try {
    await runQuery(
      'UPDATE users SET twofa_secret = NULL, twofa_enabled = 0 WHERE id = ?',
      [req.session.userId]
    );
    res.json({ message: 'Two-Factor Authentication disabled' });
  } catch (err) {
    next(err);
  }
});

// Get current logged-in user
app.get('/api/me', requireAuth, async (req, res, next) => {
  try {
    const user = await getOne(
      'SELECT id, email, twofa_enabled, created_at FROM users WHERE id = ?',
      [req.session.userId]
    );
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user: { ...user, twofa_enabled: Boolean(user.twofa_enabled) } });
  } catch (err) {
    next(err);
  }
});

// Logout
app.post('/api/logout', requireAuth, (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('sid');
    res.json({ message: 'Logged out' });
  });
});

// Safe error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal Server Error' });
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});