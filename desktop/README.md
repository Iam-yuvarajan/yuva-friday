# FRIDAY Windows companion

Runs locally in the notification tray, independently of the browser. Windows must be signed in and awake. This is an English-first companion with local Vosk speech recognition and speaker matching. It is separate from the website's browser microphone.

Run `powershell -ExecutionPolicy Bypass -File desktop/setup.ps1` once, then open `desktop/Friday.cmd`. Enroll five voice samples, start FRIDAY, and enable automatic startup in the launcher. Quit or pause from the tray menu. Quit the running companion before enrolling again.

Say “Hey Friday, please tell me what you can do” and pause. Continue speaking during the following 60 seconds. Every utterance is compared with your voice profile. Short wake phrases may lack enough speaker information. Say a longer phrase if the tray status says your voice was not verified.

Supported local commands include “open calculator”, “open notepad”, “open Friday”, “lock my laptop”, “shut down my laptop”, “restart my laptop”, “cancel” and “stop listening”. Shutdown and restart require a second verified “confirm shutdown” or “confirm restart” within 20 seconds. The app never runs freeform speech or AI-generated shell commands. Tests do not execute power commands.

Cloud conversation uses the existing local `GROQ_API_KEY` from `.env` or the process environment. Only verified conversational text is sent to Groq. Wake audio and the speaker fingerprint stay local. Microphone audio is held in memory and discarded, not recorded to files. API keys and profiles are excluded from Git.

Speaker matching is experimental and is not a secure biometric authentication system. It can reject the owner, accept a similar voice, or accept playback of a recording. The threshold has not been calibrated on this owner or tested with impostor voices. Do not rely on it to protect sensitive accounts or files. All power commands still require confirmation. Save work before requesting shutdown or restart.

Models come from https://alphacephei.com/vosk/models (English small model, about 40 MB, plus speaker model, about 13 MB). Python and dependency downloads require additional storage. No paid wake-word service is used.

Run tests with `.desktop/python/python.exe -m unittest discover -s desktop -p test_*.py`. Live wake-word accuracy, owner matching and shutdown require testing on the user's microphone. Actual shutdown is intentionally not part of automated verification.
