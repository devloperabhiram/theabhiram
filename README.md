# Abhiram Behera — Engineering Portfolio (v2)

Upgraded in place from the original static HTML/CSS/Vanilla JS portfolio deployed at [https://abhirambehera.netlify.app/](https://abhirambehera.netlify.app/).

## Tech Stack & Architecture

Preserves the original zero-framework static HTML/CSS/Vanilla JS deployment model while adding **Tailwind CSS v4** (`@tailwindcss/cli`) compiled to `css/tailwind.css` for consistent utility tokens, plus clean modular stylesheets and scripts:

```text
├── index.html                  # Semantic HTML5 shell, SEO metadata & JSON-LD
├── 404.html                    # Branded Light Liquid Glass not-found page
├── package.json                # Tailwind CSS v4 build & JS syntax check scripts
├── src/input.css               # Tailwind v4 entry + @theme design tokens
├── css/
│   ├── tailwind.css            # Compiled minified Tailwind v4 output
│   ├── tokens.css              # Light Liquid Glass design tokens & optional dark mode
│   ├── base.css                # @layer base reset, typography, code highlighting, buttons
│   └── sections.css            # Refined compact layout & responsive styles
├── js/
│   ├── data.js                 # Centralized editable content model & config
│   ├── motion.js               # Theme, sliding nav pill, scroll progress, hero canvas
│   ├── journey.js              # One-way non-reversible pipe & staircase state machine
│   ├── skills.js               # 6 interactive 3D flip skill cards + code-token rain
│   ├── projects.js             # Resume builds, filter pills, search & prev/next modal
│   ├── contact.js              # Validation, honeypot, serverless handler + mailto fallback
│   ├── command.js              # Deterministic Ctrl+K / Cmd+K local navigation palette
│   └── app.js                  # Hydrates shared UI, copy buttons & boots modules
├── assets/
│   ├── profile.jpg             # Active profile portrait
│   └── Abhiram_Behera_Resume.pdf # Preserved original resume PDF
├── netlify/functions/
│   └── contact.js              # Optional Resend API serverless email handler
├── netlify.toml                # Publish config, functions dir & security/cache headers
├── Dockerfile                  # Non-root production Nginx static container
├── docker-compose.yml          # Local container runner (+ optional Postgres blueprint)
├── .env.example                # Placeholder environment variables
├── robots.txt
└── sitemap.xml
```

## Running Locally

Open `index.html` directly in a browser, **or** serve over HTTP (recommended for BroadcastChannel & Netlify function testing):

```bash
python -m http.server 8080
```

Or with Node:

```bash
npx serve .
```

## Deploying to Netlify

The repository keeps static publishing at `.` via `netlify.toml`.

1. Connect the repo or drag-and-drop the folder in Netlify.
2. Optional contact email delivery via **Resend**: add `RESEND_API_KEY` and `CONTACT_TO_EMAIL` (and optional `CONTACT_FROM_EMAIL`) under **Site configuration → Environment variables**.
3. If those variables are not set, the contact form validates input and transparently provides a pre-filled `mailto:` draft instead of faking delivery.

## Running with Docker

```bash
docker build -t abhiram-portfolio .
docker run -p 8080:8080 abhiram-portfolio
```

Or using Docker Compose:

```bash
docker compose up --build
```

Then visit `http://localhost:8080`.

## Management Platform (3 Independent Panels)

The portfolio includes three strictly role-isolated, Firebase-powered panels plus a minimal role launcher hub at `/portal/`:

- **`/super-admin/`** — Super Admin Panel: Admin account lifecycle, invitations, 15-module granular Permission Matrix (with temporary expiry), Access Requests & Approvals, Immutable Audit Logs, Security Center (emergency lockdown), Notifications, Reports, Backup & Recovery, Administrative Policies, and shared Profile & Security.
- **`/developer/`** — Developer Panel: Full website content manager, Pages & Section ordering/visibility, Draft vs. Published & Version History, Design tokens, Navigation & Footer, Media & Assets (Firebase Storage), SEO Manager, live System Health probes, redacted Logs & Diagnostics, Database record counts, Security Diagnostics, Integrations, Deployments, measured Browser Performance, Maintenance Mode, Docs, and shared Profile & Security.
- **`/admin/`** — Restricted Admin Panel: Navigation, widgets, routes, and CRUD actions are generated dynamically from the authenticated Admin's effective permissions assigned by Super Admin. Includes Access Request submission and shared Profile & Security.
- **`/portal/`** — Clean role entry hub linking to the three panels (zero duplicate login forms or modules).

### 5-Step Firebase Setup

1. **Create a Firebase project** and enable:
   - **Authentication** → Sign-in method → **Email/Password** (and optional **Phone** for OTP mobile number updates)
   - **Cloud Firestore** (production mode)
   - **Realtime Database** (production mode)
   - **Firebase Storage** (optional, for Media Manager & profile photo uploads)
2. **Paste your public Web App config** into `js/firebase-config.js` (`apiKey`, `authDomain`, `databaseURL`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).
3. **Deploy security rules** from the repo root:
   ```bash
   firebase deploy --only firestore:rules,database
   ```
4. **Bootstrap your first `super_admin`** (public self-registration is strictly disabled):
   - Create your email/password user in **Firebase Console → Authentication → Users** and copy the **UID**.
   - In **Cloud Firestore**, create document `users/<UID>`:
     ```json
     {
       "uid": "<UID>",
       "email": "devloperabhiram@gmail.com",
       "displayName": "Abhiram Behera",
       "role": "super_admin",
       "active": true,
       "status": "active",
       "permissions": {
         "editContent": true,
         "manageUsers": true,
         "viewAuditLogs": true,
         "publishContent": true,
         "manageProjects": true,
         "manageSkills": true,
         "manageSettings": true,
         "manageMedia": true
       }
     }
     ```
   - In **Realtime Database**, create node `userStatus/<UID>`:
     ```json
     {
       "active": true,
       "role": "super_admin"
     }
     ```
5. **Server-side backend (`netlify/functions/admin-users.js`, `system-health.js`, `contact.js`)**:
   - Install `firebase-admin` (`npm i firebase-admin`) before deploying live Admin user creation/deletion/session-revocation.
   - Add `FIREBASE_SERVICE_ACCOUNT_JSON` (or `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`) and `FIREBASE_DATABASE_URL` in **Netlify → Environment variables**.
   - Never commit service-account JSON or `.env` files.

## Updating Content

Edit `js/data.js` for default static fallback content, or publish live overrides (Draft → Publish + version snapshots) from **`/developer/`** once Firebase is configured.
