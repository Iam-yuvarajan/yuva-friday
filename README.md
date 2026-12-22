# Friday • YUVA AI
A Vercel adaptation of Yuvarajan's personal assistant. Uses the original memory command parser, Friday upload controls and Groq integration. No old passwords, records or conversations are included.

## Start
Use Node.js 24. Run npm ci, npm run build and npm test. For optional cloud roles, copy .env.example to .env and set GROQ_API_KEY and a strong unique CREATOR_PASSWORD. Run npm start and open http://127.0.0.1:3000. Vercel uses the project root and public output directory. Add environment variables for Production and redeploy after changing them. Never put keys in public files.

## Device AI
Choose Start device AI on first use. A pinned copy of SmolLM2-360M-Instruct (Q4) loads from Hugging Face. Allow about 415 MB including browser runtime and tokenizer. The browser may cache it. This build runs text generation in a WebAssembly worker. It needs enough available RAM and a modern browser. Use English and short questions. The small model can produce inaccurate responses. Text attachments use an excerpt of up to 1,600 characters in device mode. Device AI does not perform live web searches or image recognition. Microphone transcription depends on the browser and may use an external service.

## Wake word
The Hey Friday control uses browser speech recognition only while the page is open and enabled. It is not background listening and does not work with the browser closed. No Windows tray companion or verified Hey Friday wake model is included.

## Use
Try "task Revise DSP", "show tasks", "done 1", "remember that I prefer examples", "show notes", "forget 1", "time" or "remind me in 2 minutes to revise". These run locally. Reminders need an open, active browser tab. Guests and shared roles have session-only notes. Creator tasks and notes are stored in browser local storage, readable by anyone with device access. Avoid shared devices. Chat context lasts until refresh or new chat. Private mode excludes context and notes. Private requests still go to the provider. Web sends the current prompt and attached text to the web model. Do not attach confidential documents. Print to PDF through the browser. File input accepts text PDFs (first 24k characters), plain text, CSV, Markdown, JPG, WebP and PNG. Speech support varies by browser.

## Live information and personal context
Online Creator questions about current news automatically use Groq's browser-search tool. Weather questions use Open-Meteo with Hosur as the default location; questions explicitly asking about "here" can request browser location permission. Daily briefings combine live information with saved notes, tasks, reminders and up to 30 days of recent activity from this browser. Use "forget activity" to clear that activity. Explicit device-spec questions include only approximate browser-reported platform, logical processors and memory; the browser cannot report the exact CPU model. Private mode skips automatic live tools and personal context; an explicitly enabled Web request still uses the existing web provider. Device AI is offline. Cross-device sync, browser-closed reminders, and Google Calendar/Gmail/GitHub account integrations are not configured.
Briefings may include goals and project progress only when they are explicitly present in saved notes or recent activity; Friday must not infer them.

## Scope
Groq sign-in appears only with configured passwords and a key. Successful sign-in persists for 30 days in an HttpOnly, SameSite=Strict cookie (Secure on Vercel); signing out clears it. Leave ENABLE_GATEWAY unset. Web and image models require compatible provider access. Passwords identify roles rather than individual accounts. Only configure trusted users. In-process throttling is per instance. Avoid distributing passwords. Model tests use mocked responses. The app runs no background jobs.

## Optional Windows GitHub publish
Extract the ZIP in a new directory. Install Git for Windows, double-click Publish-GitHub.cmd and authenticate with GitHub when prompted. It publishes only the listed files to Iam-yuvarajan/yuva-friday on main. It never force pushes. The current Vercel deployment was uploaded directly. Connect the repository separately for future automatic deployments.
