# 🔐 Secure Login System: Node.js Authentication & 2FA Web App license

![Node.js](https://img.shields.io/badge/node.js-6DA55F?style=for-the-badge&logo=node.js&logoColor=white)
![Express.js](https://img.shields.io/badge/express.js-%23404d59.svg?style=for-the-badge&logo=express&logoColor=%2361DAFB)
![SQLite](https://img.shields.io/badge/sqlite-%2307405e.svg?style=for-the-badge&logo=sqlite&logoColor=white)
![JavaScript](https://img.shields.io/badge/javascript-%23323330.svg?style=for-the-badge&logo=javascript&logoColor=%23F7DF1E)
![License](https://img.shields.io/badge/license-MIT-blue.svg?style=for-the-badge)

**Secure Login System** is a full-stack authentication web application built with **Node.js**, **Express**, and **SQLite** that implements practical backend and frontend security controls for user registration, login, session management, and Two-Factor Authentication (2FA). It combines **Joi** schema validation, **`bcrypt`** password hashing, **parameterized SQLite queries**, **`Helmet`** HTTP security headers, **`express-rate-limit`**, and **TOTP authenticator verification** (`speakeasy` + `qrcode`) behind a responsive web UI.

## 🚀 Features

- **Account Registration & Login with Password Hashing:** Hashes passwords with salted `bcrypt` before storing them in SQLite and verifies credentials safely during sign-in.
- **Schema-Based Input Validation:** Validates email addresses, password lengths, and 6-digit 2FA tokens using `Joi` while stripping unknown fields.
- **SQL Injection Protection:** Executes all SQLite reads and writes via parameterized queries (`?`) rather than string concatenation.
- **Session Management & Logout:** Uses `express-session` with `httpOnly` cookies, regenerates session IDs on authentication state transitions, and destroys sessions while clearing cookies on logout.
- **Optional Two-Factor Authentication (2FA):** Supports TOTP setup via QR code or manual secret key (compatible with Google Authenticator and Authy) and enforces a second verification step on login when enabled.
- **Defense-in-Depth Middleware:** Applies `Helmet` security headers (with a Content Security Policy allowing inline data-URI QR images), payload size limits, rate limiting on auth routes, and generic `500` error responses without leaking stack traces.

---

## 🛠️ Tech Stack

| Layer             | Technology                                                         |
| :---------------- | :----------------------------------------------------------------- |
| **Runtime & Web** | Node.js & Express (`express-session`, `express-rate-limit`, `helmet`) |
| **Auth & 2FA**    | `bcrypt`, `speakeasy`, `qrcode`                                    |
| **Validation**    | `joi`                                                              |
| **Database**      | SQLite (`sqlite3`) with parameterized queries                      |
| **Frontend**      | HTML5, CSS3, Vanilla JavaScript (`public/`)                        |

---

## 📂 Project Structure

~~~text
secure-login-system/
├── .env                  # Secret keys & runtime config (ignored by Git)
├── .env.example          # Safe environment variable template for setup
├── .gitignore            # Excludes node_modules, .env, and *.db files
├── package.json          # Dependencies and project metadata
├── package-lock.json     # Locked dependency versions
├── server.js             # Express server, auth/2FA routes, sessions & error handler
├── db.js                 # SQLite database initialization & parameterized query helpers
├── validation.js         # Joi validation schemas for credentials and 6-digit OTPs
├── auth.db               # Local SQLite database file (auto-created at runtime, ignored)
├── README.md             # Project documentation
└── public/               # Static frontend assets served by Express
    ├── index.html        # Login, register, 2FA verification & user dashboard UI
    ├── style.css         # Card layout, tabs, badges & alert styling
    └── app.js            # Client-side API calls, view switching & 2FA setup flow
~~~

---

## ⚙️ How to Run

1. **Clone or open the repository** in your terminal:
   ~~~bash
   git clone https://github.com/meetpotdar777/secure-login-system.git
   cd secure-login-system
   ~~~

2. **Install dependencies & configure environment variables:**
   ~~~bash
   npm install
   cp .env.example .env    # On Windows PowerShell: Copy-Item .env.example .env
   ~~~
   Update `SESSION_SECRET` in `.env` with a strong random string before running.

3. **Start the server:**
   ~~~bash
   node server.js
   ~~~

4. **Test the web app:**
   - Open `http://localhost:3000` in your browser.
   - Register a new account with an email and an 8+ character password.
   - Click **Enable 2FA** on the dashboard, scan the QR code in an authenticator app (or use the manual key), and confirm with a 6-digit code.
   - Click **Logout**, sign back in, and verify the 6-digit 2FA prompt before accessing the dashboard.

---

## 🧠 Security Architecture & Endpoints

The application enforces security checks across input validation, storage, session handling, and API routes:

| Layer / Route        | Mechanism / Purpose                                                        |
| :------------------- | :------------------------------------------------------------------------- |
| `POST /api/register` | Validates payload with `Joi`, checks duplicate email safely, hashes password with `bcrypt`, and starts a session |
| `POST /api/login`    | Verifies password with `bcrypt.compare`; routes to `POST /api/login/2fa` if 2FA is enabled |
| `POST /api/2fa/setup` & `enable` | Generates a base32 TOTP secret and QR code (`qrcode`), then activates 2FA after verifying a 6-digit code |
| `GET /api/me`        | Protected route (`requireAuth`) returning the authenticated user's profile and 2FA status |
| `POST /api/logout`   | Destroys the server session, clears the `sid` cookie, and ends the authenticated state |
| `Helmet` & Limiter   | Sets HTTP security headers and caps repeated requests on authentication endpoints |

---

## 📊 Authentication & 2FA Flow Stages

The login and 2FA lifecycle runs through four stages:

🔵 **Stage 1 – Credential Validation & Hashing:** `validation.js` validates input with `Joi`, and `bcrypt` hashes passwords on registration or checks them on login

🟢 **Stage 2 – Password & 2FA Gate:** `server.js` verifies credentials via parameterized SQLite queries (`db.js`) and checks whether `twofa_enabled` is active on the account

🟡 **Stage 3 – Session Issuance:** Calls `req.session.regenerate(...)` after password or 2FA verification to prevent session fixation and issue an `httpOnly` session cookie

🔴 **Stage 4 – Protected Access & Logout:** Grants access to `/api/me` and 2FA settings while authenticated, and clears the session and cookie on `/api/logout`

> **💡 Production Note:** Replace the default in-memory session store with a persistent store (such as `connect-sqlite3`), run the application over **HTTPS** with `NODE_ENV=production`, and run `npm audit` periodically to check package advisories.

---

## 🎯 Output

<p align="center">
  <img src="secure_login_system.png" width="1000" title="GeoAQI Engine">
</p>

<p align="center">
  <img src="secure_login_system_output.png" width=1000" title="GeoAQI Engine">
</p>

---
## 👨‍💻 Author

**Meet Potdar**  
*Full-Stack & Python Developer*

---

*Built with ❤️ using Node.js, Express, and SQLite*
