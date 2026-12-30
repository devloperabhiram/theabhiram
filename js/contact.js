/* ==========================================================================
   CONTACT FORM — Validation, Spam Protection & Honest Submission Handling
   - Supports Netlify serverless function (/.netlify/functions/contact)
     backed by Resend API + optional PostgreSQL when configured via env vars.
   - NEVER fakes a successful backend delivery when credentials/endpoint
     are unavailable: offers an explicit pre-filled mailto fallback instead.
   ========================================================================== */

window.ABPortfolio = window.ABPortfolio || {};

(function (app) {
  app.initContact = function () {
    const form = document.getElementById('contact-form');
    if (!form) return;

    const statusBox = document.getElementById('form-status');
    const submitBtn = document.getElementById('contact-submit');
    const renderedAt = Date.now();

    function setError(id, msg) {
      const el = document.getElementById(id);
      if (el) el.textContent = msg || '';
    }

    function esc(str) {
      return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function setStatus(type, html) {
      statusBox.className = `form-status show ${type}`;
      statusBox.innerHTML = html;
    }

    function buildMailto(data) {
      const subject = encodeURIComponent(`[Portfolio Inquiry] ${data.topic} — ${data.name}`);
      const body = encodeURIComponent(`Name: ${data.name}\nEmail: ${data.email}\nTopic: ${data.topic}\n\n${data.message}`);
      return `mailto:${app.DATA.config.email}?subject=${subject}&body=${body}`;
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      statusBox.className = 'form-status';

      const name = form.name.value.trim();
      const email = form.email.value.trim();
      const topic = form.topic.value.trim();
      const message = form.message.value.trim();
      const companyTrap = form.website ? form.website.value.trim() : '';

      let valid = true;
      setError('err-name', '');
      setError('err-email', '');
      setError('err-message', '');

      if (name.length < 2) { setError('err-name', 'Please enter your name (at least 2 characters).'); valid = false; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('err-email', 'Please enter a valid email address.'); valid = false; }
      if (message.length < 12) { setError('err-message', 'Please share a brief message (at least 12 characters).'); valid = false; }
      if (!valid) return;

      // Silent spam guards (honeypot + minimum fill time)
      if (companyTrap || Date.now() - renderedAt < 1800) {
        setStatus('error', 'Submission blocked by automated spam check. Please wait a moment and try again.');
        return;
      }

      const payload = { name, email, topic, message, submittedAt: new Date().toISOString() };
      const endpoint = app.DATA.config.contactEndpoint;

      submitBtn.disabled = true;
      const origHTML = submitBtn.innerHTML;
      submitBtn.innerHTML = '<i class="fas fa-circle-notch fa-spin" aria-hidden="true"></i> Sending…';

      try {
        if (!endpoint || location.protocol === 'file:') {
          throw new Error('NO_BACKEND');
        }
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));

        if (res.ok && data.ok) {
          setStatus('success', `<i class="fas fa-circle-check" aria-hidden="true"></i> <strong>Message delivered.</strong> Thank you, ${esc(name)}. I will respond to <strong>${esc(email)}</strong> soon.`);
          form.reset();
          app.showToast('Message sent successfully', 'fas fa-check');
          return;
        }
        throw new Error(data.error || 'SERVER_UNCONFIGURED');
      } catch (err) {
        // Fallback without exposing backend/config terms or faking delivery
        const mailtoHref = buildMailto(payload);
        const reason = err.message === 'NO_BACKEND'
          ? 'Something went wrong sending right now. Please try again after some time, or email directly below.'
          : 'Internal error. Please try again after some time, or email directly below.';
        setStatus(
          'info',
          `<i class="fas fa-circle-info" aria-hidden="true"></i> <strong>Unable to send automatically:</strong> ${reason}<br><br><a class="btn btn-primary btn-sm" href="${mailtoHref}"><i class="fas fa-envelope" aria-hidden="true"></i> Open Email to ${app.DATA.config.email}</a>`
        );
      } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = origHTML;
      }
    });
  };
})(window.ABPortfolio);
