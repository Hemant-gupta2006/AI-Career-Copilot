# AI Career Copilot — Resume Intelligence Studio

An AI-powered Resume Analyzer & Prompt Engineering Studio built with **Google Gemini API**, featuring a secure Vercel serverless proxy (`/api/analyze`), client-side PDF resume parsing, multi-persona Prompt Engineering Studio with versioning, skill-gap matrix, ATS bullet rewriter, English/Hindi support, history tracking, PDF report export, dark mode, and brand customization.

## Features

- **5 Core ATS Diagnostics**: ATS Match Score (0–100 + 4 sub-scores), Executive Summary, Strengths, Missing Keywords (click-to-copy), and Recommended Improvements.
- **Advanced Intelligence**:
  - **Skill Gap Matrix** (Matched Skills vs. Skill Gaps)
  - **ATS Bullet Rewriter** (Before → After quantified rewrites)
  - **Seniority Fit & Estimated Salary Band**
  - **Structured JSON Inspector** for prompt engineering verification
- **PDF Resume Upload**: Drag-and-drop `.pdf`, `.txt`, or `.md` parsing directly in the browser via Mozilla `pdf.js`.
- **Prompt Engineering Studio & Versioning**: Interactive 4-part prompt framework (`ROLE`, `TASK`, `OUTPUT FORMAT`, `RULES`) with 4 built-in personas (*General ATS Coach*, *FAANG Tech Specialist*, *Fresh Grad Advisor*, *Career Transition Guide*) and version history.
- **Multi-Model & Multi-Language**: Switch between `gemini-3.5-flash`, `gemini-3.5-flash-lite`, `gemini-3.6-flash`, and `gemini-3.8-flash` (with automatic fallback), plus full **English / हिन्दी (Hindi)** UI and report translation.
- **History & Score Delta Tracking**: Persisted locally in `localStorage` with search/filter and automatic score change comparison.
- **PDF & Markdown Export**: Download formatted ATS PDF reports (`jsPDF` / print-to-PDF) or copy Markdown/JSON.
- **Dark Mode & Brand Themes**: 5 color palettes and editable app/owner branding.

## Project Structure

```
├── index.html          # Main application UI
├── styles.css          # Design system, light/dark themes, responsive & print styles
├── assets/
│   └── app.js          # Frontend state, PDF.js, Prompt Studio, History, Exports
├── api/
│   ├── _gemini.js      # Shared Gemini API client, JSON extractor & normalizer
│   ├── analyze.js      # Vercel serverless endpoint (POST /api/analyze)
│   └── health.js       # Health & env-key check endpoint (GET /api/health)
├── scripts/
│   └── dev-server.js   # Zero-dependency local Node.js dev server
├── vercel.json         # Vercel deployment config
├── .env.example        # Environment variable template
└── package.json
```

## Quick Start (Local)

1. Copy `.env.example` to `.env` and add your free Gemini API key from [Google AI Studio](https://aistudio.google.com):
   ```env
   GEMINI_API_KEY=AIzaSy...your_key_here
   PORT=3000
   ```
2. Start the local server (requires Node.js 18+, zero `npm install` needed):
   ```bash
   npm start
   ```
3. Open `http://localhost:3000` in your browser.

> You can also enter a temporary API key directly in the in-app **Settings** modal if you open `index.html` without running a server.

## Deploy on Vercel (Recommended — Keeps API Key Hidden)

1. Push this repository to GitHub (`.env` is already ignored via `.gitignore`).
2. Import the repository in [Vercel](https://vercel.com) with **Framework Preset: `Other`**.
3. Go to **Project Settings → Environment Variables** and add:
   - Name: `GEMINI_API_KEY`
   - Value: your Gemini API key (`AIza...`)
4. Deploy (or redeploy) — `/api/analyze` will automatically use `process.env.GEMINI_API_KEY` securely on the server without exposing it to the browser.
