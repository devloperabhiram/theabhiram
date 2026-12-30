/* ==========================================================================
   NETLIFY SERVERLESS — GENUINE SYSTEM HEALTH & CONFIGURATION CHECK
   Returns honest boolean configuration flags + server timestamp.
   NEVER exposes secrets, API keys, passwords, or fabricated uptime/metrics.
   ========================================================================== */

exports.handler = async function (event) {
  const start = Date.now();
  const headers = {
    'Content-Type': 'application/json',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store'
  };

  if (event.httpMethod !== 'GET' && event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ ok: false, error: 'Method Not Allowed' }) };
  }

  const hasAdminJson = Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
  const hasAdminTriple = Boolean(
    process.env.FIREBASE_PROJECT_ID &&
    process.env.FIREBASE_CLIENT_EMAIL &&
    process.env.FIREBASE_PRIVATE_KEY
  );
  const adminConfigured = hasAdminJson || hasAdminTriple;
  const rtdbUrlConfigured = Boolean(process.env.FIREBASE_DATABASE_URL);
  const resendConfigured = Boolean(process.env.RESEND_API_KEY && process.env.CONTACT_TO_EMAIL);
  const postgresConfigured = Boolean(process.env.DATABASE_URL);

  return {
    statusCode: 200,
    headers,
    body: JSON.stringify({
      ok: true,
      checkedAtMs: Date.now(),
      durationMs: Date.now() - start,
      runtime: 'netlify-function-node',
      nodeVersion: process.version,
      services: {
        serverlessApi: { status: 'healthy', detail: 'Function responded' },
        firebaseAdminSdk: {
          status: adminConfigured ? 'configured' : 'not configured',
          detail: adminConfigured ? 'Server credentials present' : 'Set FIREBASE_SERVICE_ACCOUNT_JSON or triple vars'
        },
        realtimeDatabaseUrl: {
          status: rtdbUrlConfigured ? 'configured' : 'not configured',
          detail: rtdbUrlConfigured ? 'Server RTDB URL set' : 'FIREBASE_DATABASE_URL not set'
        },
        resendEmail: {
          status: resendConfigured ? 'configured' : 'not configured',
          detail: resendConfigured ? 'Email delivery configured' : 'RESEND_API_KEY / CONTACT_TO_EMAIL missing'
        },
        postgresql: {
          status: postgresConfigured ? 'configured' : 'not configured',
          detail: postgresConfigured ? 'DATABASE_URL set (not probed here)' : 'No PostgreSQL URL configured'
        }
      }
    })
  };
};
