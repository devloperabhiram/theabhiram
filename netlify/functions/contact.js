/* ==========================================================================
   NETLIFY SERVERLESS CONTACT HANDLER (Resend + Optional Firestore Logging)
   - Uses Resend API when RESEND_API_KEY is configured in Netlify env vars.
   - Optionally stores real inquiries in Firestore `contactInquiries` when
     Firebase Admin SDK credentials are configured.
   - Zero secrets in frontend code. Never fakes successful delivery.
   ========================================================================== */

let cachedAdmin = null;
function tryGetFirestore() {
  if (cachedAdmin !== null) return cachedAdmin || null;
  try {
    const admin = require('firebase-admin');
    if (!admin.apps.length) {
      if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
        admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)) });
      } else if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
        admin.initializeApp({
          credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
          })
        });
      } else {
        cachedAdmin = false;
        return null;
      }
    }
    const { getFirestore } = require('firebase-admin/firestore');
    cachedAdmin = getFirestore(process.env.FIREBASE_FIRESTORE_DATABASE_ID || 'default');
    return cachedAdmin;
  } catch {
    cachedAdmin = false;
    return null;
  }
}

exports.handler = async function (event) {
  const headers = {
    'Content-Type': 'application/json',
    'X-Content-Type-Options': 'nosniff'
  };

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ ok: false, error: 'Method Not Allowed' }) };
  }

  let body;
  try { body = JSON.parse(event.body || '{}'); }
  catch { return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: 'Invalid JSON payload' }) }; }

  const name = String(body.name || '').trim().slice(0, 120);
  const email = String(body.email || '').trim().slice(0, 200);
  const topic = String(body.topic || 'General Inquiry').trim().slice(0, 120);
  const message = String(body.message || '').trim().slice(0, 4000);

  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 12) {
    return { statusCode: 422, headers, body: JSON.stringify({ ok: false, error: 'Validation failed' }) };
  }

  /* Best-effort persist into Firestore contactInquiries if Admin SDK configured */
  let stored = false;
  const fs = tryGetFirestore();
  if (fs) {
    try {
      const admin = require('firebase-admin');
      await fs.collection('contactInquiries').add({
        name,
        email,
        topic,
        message,
        status: 'new',
        source: 'public_contact_form',
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        createdAtMs: Date.now()
      });
      stored = true;
    } catch { /* non-blocking if Firestore write fails */ }
  }

  const apiKey = process.env.RESEND_API_KEY;
  const toEmail = process.env.CONTACT_TO_EMAIL;
  const fromEmail = process.env.CONTACT_FROM_EMAIL || 'Portfolio <onboarding@resend.dev>';

  if (!apiKey || !toEmail) {
    if (stored) {
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true, provider: 'firestore', stored: true }) };
    }
    return {
      statusCode: 503,
      headers,
      body: JSON.stringify({
        ok: false,
        error: 'Internal error. Please try again later.'
      })
    };
  }

  const safe = (str) => str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        reply_to: email,
        subject: `[Portfolio] ${topic} — ${name}`,
        html: `
          <h2>New Portfolio Inquiry</h2>
          <p><strong>Name:</strong> ${safe(name)}</p>
          <p><strong>Email:</strong> ${safe(email)}</p>
          <p><strong>Topic:</strong> ${safe(topic)}</p>
          <p><strong>Message:</strong></p>
          <p>${safe(message).replace(/\n/g, '<br>')}</p>
        `
      })
    });

    if (!res.ok) {
      return { statusCode: 502, headers, body: JSON.stringify({ ok: false, error: 'Something went wrong. Please try again after some time.' }) };
    }

    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, provider: 'resend', stored }) };
  } catch {
    return { statusCode: 500, headers, body: JSON.stringify({ ok: false, error: 'Internal error. Please try again later.', stored }) };
  }
};
