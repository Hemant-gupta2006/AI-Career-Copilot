/**
 * Shared Gemini API handler used by both Vercel serverless functions (/api/analyze)
 * and the local Node.js development server (server.js).
 */

const ALLOWED_MODELS = new Set([
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash',
  'gemini-flash-lite-latest',
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite'
]);

const DEFAULT_MODEL = 'gemini-3.5-flash';
const FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.6-flash',
  'gemini-flash-lite-latest',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview'
];

function resolveApiKey(headerKey) {
  const envKey = (process.env.GEMINI_API_KEY || '').trim();
  if (envKey && envKey !== 'YOUR_API_KEY_HERE') {
    return { key: envKey, source: 'server_env' };
  }
  const clientKey = (headerKey || '').trim();
  if (clientKey && clientKey !== 'YOUR_API_KEY_HERE') {
    return { key: clientKey, source: 'client_header' };
  }
  return { key: '', source: 'none' };
}

function sanitizeModel(model) {
  const cleaned = typeof model === 'string' ? model.trim() : '';
  return ALLOWED_MODELS.has(cleaned) ? cleaned : DEFAULT_MODEL;
}

function extractJsonObject(text) {
  if (!text || typeof text !== 'string') {
    throw new Error('Empty response from Gemini API.');
  }
  const stripped = text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    return JSON.parse(stripped);
  } catch {
    const match = stripped.match(/\{[\s\S]*\}/);
    if (!match) {
      throw new Error('AI response did not contain a valid JSON object. Check your Output Format prompt rules.');
    }
    try {
      return JSON.parse(match[0]);
    } catch (err) {
      throw new Error(`Invalid JSON returned by AI: ${err.message}`);
    }
  }
}

function normalizeAnalysis(raw) {
  const score = Number.isFinite(Number(raw.ats_score))
    ? Math.min(100, Math.max(0, Math.round(Number(raw.ats_score))))
    : 0;

  const toList = (val) =>
    Array.isArray(val)
      ? val.map((item) => String(item).trim()).filter(Boolean)
      : [];

  const sub = raw.sub_scores && typeof raw.sub_scores === 'object' ? raw.sub_scores : {};
  const clampSub = (v, fallback) =>
    Number.isFinite(Number(v)) ? Math.min(100, Math.max(0, Math.round(Number(v)))) : fallback;

  const rewrites = Array.isArray(raw.bullet_rewrites)
    ? raw.bullet_rewrites
        .filter((r) => r && (r.before || r.after))
        .map((r) => ({
          before: String(r.before || '').trim(),
          after: String(r.after || '').trim(),
          reason: String(r.reason || '').trim()
        }))
    : [];

  return {
    ats_score: score,
    role_title: String(raw.role_title || '').trim(),
    seniority_match: String(raw.seniority_match || '').trim(),
    estimated_salary_band: String(raw.estimated_salary_band || '').trim(),
    summary: String(raw.summary || '').trim(),
    sub_scores: {
      keyword_match: clampSub(sub.keyword_match, score),
      experience_fit: clampSub(sub.experience_fit, score),
      impact_metrics: clampSub(sub.impact_metrics, Math.max(0, score - 5)),
      clarity_formatting: clampSub(sub.clarity_formatting, Math.min(100, score + 5))
    },
    strengths: toList(raw.strengths),
    missing_keywords: toList(raw.missing_keywords),
    matched_skills: toList(raw.matched_skills),
    skill_gaps: toList(raw.skill_gaps),
    improvements: toList(raw.improvements),
    bullet_rewrites: rewrites
  };
}

async function callGemini({ apiKey, model, prompt, expectJson = true, maxTokens = 4096 }) {
  const candidates = [model, ...FALLBACK_MODELS.filter((m) => m !== model)];
  let lastError = null;

  for (const candidateModel of candidates) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const generationConfig = {
      temperature: 0.3,
      maxOutputTokens: maxTokens
    };
    if (expectJson) {
      generationConfig.responseMimeType = 'application/json';
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig
        })
      });
    } catch (fetchErr) {
      clearTimeout(timer);
      lastError = new Error(fetchErr.name === 'AbortError' ? `${candidateModel} timed out.` : fetchErr.message);
      lastError.status = 504;
      continue;
    }
    clearTimeout(timer);

    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      const apiMessage = payload?.error?.message || `Gemini API returned HTTP ${response.status}`;
      const err = new Error(apiMessage);
      err.status = response.status;
      lastError = err;
      // Retry with fallback model if this model is deprecated (404) or temporarily overloaded (503/429)
      if (response.status === 404 || response.status === 503 || response.status === 429) {
        continue;
      }
      throw err;
    }

    const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      const blockReason = payload?.candidates?.[0]?.finishReason || payload?.promptFeedback?.blockReason;
      throw new Error(blockReason ? `Gemini returned empty content (${blockReason}).` : 'Empty response from Gemini.');
    }

    return { text, modelUsed: candidateModel };
  }

  throw lastError || new Error('All Gemini models failed.');
}

async function handleAnalyzeRequest(body, headers = {}) {
  const { key, source } = resolveApiKey(headers['x-gemini-api-key']);
  if (!key) {
    const err = new Error('No Gemini API key configured. Add GEMINI_API_KEY in Vercel/server environment variables or enter your key in Settings.');
    err.status = 401;
    err.code = 'MISSING_API_KEY';
    throw err;
  }

  const mode = body?.mode || 'analyze';
  const model = sanitizeModel(body?.model);

  if (mode === 'test') {
    const { text, modelUsed } = await callGemini({
      apiKey: key,
      model,
      prompt: 'Reply with exact JSON: {"status":"connected"}',
      expectJson: true,
      maxTokens: 512
    });
    const parsed = extractJsonObject(text);
    return {
      ok: true,
      model: modelUsed,
      keySource: source,
      result: parsed
    };
  }

  if (mode === 'translate') {
    const targetLang = body?.language === 'hi' ? 'Hindi (Devanagari script, natural professional career terminology)' : 'English';
    const analysis = body?.analysis;
    if (!analysis || typeof analysis !== 'object') {
      const err = new Error('Missing analysis payload for translation.');
      err.status = 400;
      throw err;
    }

    const prompt = `Translate all descriptive text values in this JSON resume analysis into ${targetLang}.
Keep all JSON keys, numbers, and technical keywords/acronyms (e.g., React, SQL, AWS, Python, ATS) accurate and untouched where standard in industry.
Return ONLY valid JSON with the exact same structure.

JSON to translate:
${JSON.stringify(analysis)}`;

    const { text, modelUsed } = await callGemini({ apiKey: key, model, prompt, expectJson: true, maxTokens: 8192 });
    const parsed = extractJsonObject(text);
    return {
      ok: true,
      model: modelUsed,
      keySource: source,
      analysis: normalizeAnalysis(parsed)
    };
  }

  // Default: mode === 'analyze'
  const resume = String(body?.resume || '').trim();
  const jobDesc = String(body?.jobDesc || '').trim();
  const systemPrompt = String(body?.systemPrompt || '').trim();
  const language = body?.language === 'hi' ? 'hi' : 'en';

  if (resume.length < 50 || jobDesc.length < 50) {
    const err = new Error('Both Resume and Job Description must be at least 50 characters.');
    err.status = 400;
    throw err;
  }

  const languageInstruction =
    language === 'hi'
      ? '\n\nIMPORTANT LANGUAGE REQUIREMENT: Write all natural-language values (summary, strengths, skill_gaps, improvements, seniority_match, bullet_rewrites reasons, etc.) in clear professional Hindi (Devanagari script), keeping technical tool/skill names and missing_keywords in standard English/industry terms.'
      : '\n\nIMPORTANT LANGUAGE REQUIREMENT: Write all feedback in clear, concise professional English.';

  const fullPrompt = `${systemPrompt}${languageInstruction}

=== RESUME ===
${resume.slice(0, 28000)}

=== JOB DESCRIPTION ===
${jobDesc.slice(0, 18000)}

Return ONLY a valid JSON object matching the exact schema specified above.`;

  const { text, modelUsed } = await callGemini({ apiKey: key, model, prompt: fullPrompt, expectJson: true, maxTokens: 8192 });
  const parsed = extractJsonObject(text);
  const normalized = normalizeAnalysis(parsed);

  if (!normalized.summary && normalized.strengths.length === 0) {
    throw new Error('AI response was missing required analysis fields. Try refining your prompt or switching models.');
  }

  return {
    ok: true,
    model: modelUsed,
    keySource: source,
    analysis: normalized,
    rawText: text
  };
}

module.exports = {
  resolveApiKey,
  sanitizeModel,
  handleAnalyzeRequest
};
