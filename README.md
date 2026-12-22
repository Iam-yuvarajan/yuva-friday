# Friday • YUVA AI
A Vercel adaptation of Yuvarajan's personal assistant. Uses the original memory command parser, Friday upload controls and Groq integration. No old passwords, records or conversations are included.

## Start
Use Node.js 24. Run npm ci, npm run build and npm test. For optional cloud roles, copy .env.example to .env and set GROQ_API_KEY and a strong unique CREATOR_PASSWORD. Run npm start and open http://127.0.0.1:3000. Vercel uses the project root and public output directory. Add environment variables for Production and redeploy after changing them. Never put keys in public files.

## Device AI
Choose Start device AI on first use. A pinned copy of SmolLM2-360M-Instruct (Q4) loads from Hugging Face. Allow about 415 MB including browser runtime and tokenizer. The browser may cache it. This build runs text generation in a WebAssembly worker. It needs enough available RAM and a modern browser. Use English and short questions. The small model can produce inaccurate responses. Text attachments use an excerpt of up to 1,600 characters in device mode. Device AI does not perform live web searches or image recognition. Microphone transcription depends on the browser and may use an external service.

## Wake word
The Hey Friday control uses browser speech recognition only while the page is open and enabled. It is not background listening and does not work with the browser closed.

## Optional Windows desktop companion
Run `powershell -ExecutionPolicy Bypass -File desktop/setup.ps1` once, then open `desktop/Friday.cmd`. Enroll the local voice profile, start FRIDAY and optionally enable automatic startup from the launcher. The companion runs in the Windows notification tray and uses local Vosk wake-word and speaker matching. It also supports the existing Groq chat key for verified conversational text.

## Use
Try "task Revise DSP", "show tasks", "done 1", "remember that I prefer examples", "show notes", "forget 1", "time" or "remind me in 2 minutes to revise". These run locally. Reminders still need an open, active browser tab. Guests and shared roles have session-only notes. Creator data remains in browser local storage and synchronizes to the authenticated cloud database when `DATABASE_URL` is configured; avoid shared devices. Chat context lasts until refresh or new chat. Private mode excludes context, notes, and cloud sync. Private requests still go to the provider. Web sends the current prompt and attached text to the web model. Do not attach confidential documents. Print to PDF through the browser. File input accepts text PDFs (first 24k characters), plain text, CSV, Markdown, JPG, WebP and PNG. Speech support varies by browser.

## Live information and personal context
Authenticated Creator questions automatically execute bounded, read-only tools for weather, news, personal context, and approximate device details as appropriate; other current-fact questions use Groq browser search. News uses dated Bing News RSS with a Google News RSS fallback, filters to trusted publisher domains and the last 48 hours, deduplicates titles/URLs, and labels older items as recent rather than trending. Weather uses Open-Meteo with Hosur as the default location; questions explicitly asking about "here" can request browser location permission. Daily briefings combine live information with saved notes, tasks, reminders and up to 30 days of recent activity from this browser. Use "forget activity" to clear that activity. Private mode skips automatic live tools and personal context; an explicitly enabled Web request still performs its requested lookup, without attaching private notes/history. Device AI is offline. Cloud sync requires `DATABASE_URL`; browser-closed reminders and Google Calendar/Gmail/GitHub account integrations are not configured.
Briefings may include goals and project progress only when they are explicitly present in saved notes or recent activity; Friday must not infer them.

## Scope
Groq sign-in appears only with configured passwords and a key. Successful sign-in persists for 30 days in an HttpOnly, SameSite=Strict cookie (Secure on Vercel); signing out clears it. Leave ENABLE_GATEWAY unset. Web and image models require compatible provider access. An optional OpenAI-compatible fallback is attempted only after an authenticated Groq request receives HTTP 429; set all of `LLM_FALLBACK_BASE_URL`, `LLM_FALLBACK_API_KEY`, and `LLM_FALLBACK_MODEL` to enable it. The fallback receives the current request, so configure only a provider you explicitly approve; no fallback or paid provider is enabled by default. Passwords identify roles rather than individual accounts. Only configure trusted users. In-process throttling is per instance. Avoid distributing passwords. Model tests use mocked responses. The app runs no background jobs.

## Optional Windows GitHub publish
Extract the ZIP in a new directory. Install Git for Windows, double-click Publish-GitHub.cmd and authenticate with GitHub when prompted. It publishes only the listed files to Iam-yuvarajan/yuva-friday on main. It never force pushes. The current Vercel deployment was uploaded directly. Connect the repository separately for future automatic deployments.
