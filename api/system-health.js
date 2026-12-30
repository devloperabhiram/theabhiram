const { handler } = require('../netlify/functions/system-health');

module.exports = async function (req, res) {
  const result = await handler({
    httpMethod: req.method,
    headers: req.headers || {},
    body: typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {})
  });
  Object.entries(result.headers || {}).forEach(([k, v]) => res.setHeader(k, v));
  res.status(result.statusCode || 200).send(result.body);
};
