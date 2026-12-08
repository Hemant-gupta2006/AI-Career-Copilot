const { resolveApiKey } = require('./_gemini');

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  const envKey = (process.env.GEMINI_API_KEY || '').trim();
  const hasServerKey = Boolean(envKey && envKey !== 'YOUR_API_KEY_HERE');
  res.statusCode = 200;
  res.end(
    JSON.stringify({
      ok: true,
      hasServerKey,
      environment: process.env.VERCEL ? 'vercel' : 'node'
    })
  );
};
