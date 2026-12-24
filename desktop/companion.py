"""FRIDAY Windows companion. Local wake/speaker recognition, optional cloud replies."""
import argparse
import ctypes
import json
import os
from pathlib import Path
import queue
import re
from html import unescape
import subprocess
import threading
import time
import urllib.request
import webbrowser

from policy import PowerConfirmation, command, distance, verified, single_title

ROOT = Path(__file__).resolve().parent
DATA = ROOT.parent / '.desktop'
PROFILE = DATA / 'voice-profile.json'
CREATE_NO_WINDOW = 0x08000000


def website_active():
    user32 = ctypes.windll.user32
    user32.GetForegroundWindow.restype = ctypes.c_void_p
    hwnd = user32.GetForegroundWindow()
    if not hwnd:
        return False
    title = ctypes.create_unicode_buffer(256)
    user32.GetWindowTextW(ctypes.c_void_p(hwnd), title, len(title))
    return 'Friday · YUVA AI' in title.value


class Companion:
    def __init__(self):
        import sounddevice as sd
        import vosk
        vosk.SetLogLevel(-1)
        self.sd = sd
        self.model = vosk.Model(str(DATA / 'models/vosk-model-small-en-us-0.15'))
        self.speaker = vosk.SpkModel(str(DATA / 'models/vosk-model-spk-0.4'))
        self.rate = int(sd.query_devices(kind='input')['default_samplerate'])
        self.rec = vosk.KaldiRecognizer(self.model, self.rate)
        self.rec.SetSpkModel(self.speaker)
        self.audio = queue.Queue(maxsize=50)
        self.stopped = threading.Event()
        self.paused = threading.Event()
        self.speaking = threading.Event()
        self.confirm = PowerConfirmation()
        self.in_call = False
        self.history = []
        self.last_title = 'Boss'
        self.icon = None

    def status(self, message):
        if self.icon:
            self.icon.title = ('FRIDAY - ' + message)[:120]
        (DATA / 'status.json').write_text(json.dumps({'status': message, 'at': time.time()}))

    def say(self, text):
        text = re.sub(r'【[^】\n]*†[^】\n]*】|[【\[](?:\d+†)?L\d+(?:[ \t]*[-–—][ \t]*L?\d+)?[】\]]'
                      r'|(?<![\w/#])(?:\d+†)?L[ \t]*\d+(?:[ \t]*[-–—][ \t]*|[ \t]+)L[ \t]*\d+\b', ' ', unescape(text))
        text = re.sub(r'\\?[*＊∗﹡]', '', text).strip()
        if not text or website_active() or self.paused.is_set():
            return
        self.speaking.set()
        # Text is passed on stdin, never interpolated into a PowerShell expression.
        script = """
        Add-Type -AssemblyName System.Speech
        $s=New-Object System.Speech.Synthesis.SpeechSynthesizer
        try {
            try { $s.SelectVoice('Microsoft Zira Desktop') }
            catch { $s.SelectVoiceByHints([System.Speech.Synthesis.VoiceGender]::Female) }
            $s.Speak([Console]::In.ReadToEnd())
        } finally { $s.Dispose() }
        """
        try:
            with subprocess.Popen(['powershell.exe', '-NoProfile', '-Command', script],
                                  stdin=subprocess.PIPE, text=True, creationflags=CREATE_NO_WINDOW,
                                  stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) as speaker:
                speaker.stdin.write(text)
                speaker.stdin.close()
                deadline = time.monotonic() + 90
                while speaker.poll() is None:
                    if website_active() or self.paused.is_set() or self.stopped.is_set() or time.monotonic() >= deadline:
                        speaker.terminate()
                        break
                    self.stopped.wait(.1)
        finally:
            self.flush()
            self.speaking.clear()

    def flush(self):
        while True:
            try:
                self.audio.get_nowait()
            except queue.Empty:
                break
        self.rec.Reset()

    def callback(self, data, frames, timing, status):
        if self.paused.is_set() or self.speaking.is_set():
            return
        try:
            self.audio.put_nowait(bytes(data))
        except queue.Full:
            pass

    def next_result(self, timeout=30, background=False):
        deadline = time.monotonic() + timeout
        while not self.stopped.is_set() and time.monotonic() < deadline:
            try:
                data = self.audio.get(timeout=.3)
            except queue.Empty:
                continue
            if background and (website_active() or self.paused.is_set()):
                return None
            if self.rec.AcceptWaveform(data):
                result = json.loads(self.rec.Result())
                if result.get('text'):
                    return result
        return None

    def stream(self):
        return self.sd.RawInputStream(samplerate=self.rate, blocksize=4000,
            channels=1, dtype='int16', callback=self.callback)

    def enroll(self):
        import tkinter as tk
        from tkinter import messagebox
        ui = tk.Tk(); ui.withdraw()
        if not messagebox.askokcancel('FRIDAY voice enrollment',
                'Record your voice locally in a quiet room. Five samples are required. '
                'Only a voice fingerprint is saved, not raw recordings. '
                'Voice matching can be mistaken or fooled by recordings. '
                'Speak English for this first version. Start now?', parent=ui):
            ui.destroy(); return
        samples = []
        with self.stream():
            while len(samples) < 5:
                if not messagebox.askokcancel('Voice sample ' + str(len(samples)+1),
                        'After clicking OK, say slowly, then pause:\n\n'
                        'Hey Friday, I am your owner and I would like you to help me with my laptop today.', parent=ui):
                    ui.destroy(); return
                self.flush()
                result = self.next_result(30)
                if not result or len(result.get('spk', [])) != 128 or result.get('spk_frames', 0) < 250:
                    messagebox.showinfo('Try again', 'Please speak for at least five seconds, then pause.', parent=ui)
                    continue
                samples.append(result['spk'])
        centroid = [sum(items)/len(samples) for items in zip(*samples)]
        spread = max(distance(sample, centroid) for sample in samples)
        if spread > .35:
            messagebox.showerror('Enrollment incomplete', 'Samples were too different. Use a quiet room and try again.', parent=ui)
            ui.destroy(); return
        PROFILE.write_text(json.dumps({'vector': centroid, 'threshold': min(.35, max(.20, spread+.08))}))
        start = messagebox.askyesno('Voice enrolled', 'Your local voice profile is ready. Start Friday in the Windows tray now?\n\n'
            'Friday will listen for "Friday" or "Hey Friday" even after you close the browser. '
            'Use the tray icon to pause or quit. Verified chat requests are sent to Groq when configured.', parent=ui)
        ui.destroy()
        return start

    def execute(self, action):
        if action in ('shutdown', 'restart'):
            self.say('Save your work. Say confirm ' + action + ' within twenty seconds, or cancel.')
            self.confirm.request(action, time.monotonic())
        elif action == 'cancel':
            self.confirm.pending = None
            subprocess.run(['shutdown.exe', '/a'], creationflags=CREATE_NO_WINDOW,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            self.say('Power request cancelled.')
        elif action == 'lock':
            self.say('Locking your laptop.'); ctypes.windll.user32.LockWorkStation()
        elif action == 'browser':
            webbrowser.open('https://yuva-friday.vercel.app')
        elif action in ('calculator', 'notepad'):
            subprocess.Popen(['calc.exe' if action == 'calculator' else 'notepad.exe'])
        elif action == 'stop':
            self.in_call = False; self.confirm.pending = None; self.say('I will wait for Hey Friday.')

    def next_title(self):
        self.last_title = 'Boss' if self.last_title == 'Sir' else 'Sir'
        return self.last_title

    def chat(self, text):
        from dotenv import dotenv_values
        config = dotenv_values(ROOT.parent / '.env')
        key = os.environ.get('GROQ_API_KEY') or config.get('GROQ_API_KEY')
        if not key:
            self.say('Cloud chat is not configured. I can open apps, lock, restart, or shut down your laptop.'); return
        title = self.next_title()
        messages = [{'role': 'system', 'content': 'You are Friday, a respectful voice assistant. '
            f'When addressing the user, use only {title} once. Never combine titles. Respond briefly in English for speech. '
            'You cannot execute commands. Never claim you have controlled the computer.'}]
        messages += self.history[-12:] + [{'role': 'user', 'content': text}]
        request = urllib.request.Request('https://api.groq.com/openai/v1/chat/completions',
            data=json.dumps({'model': 'llama-3.3-70b-versatile', 'messages': messages, 'max_tokens': 250}).encode(),
            headers={'Authorization': 'Bearer '+key, 'Content-Type': 'application/json'})
        try:
            with urllib.request.urlopen(request, timeout=25) as response:
                reply = json.load(response)['choices'][0]['message']['content']
            reply = single_title(reply, title)
            self.history += [{'role': 'user', 'content': text}, {'role': 'assistant', 'content': reply}]
            self.say(reply)
        except Exception:
            self.say('Cloud chat is unavailable right now. Local laptop commands still work.')

    def listen(self):
        import re
        profile = json.loads(PROFILE.read_text())
        while not self.stopped.is_set():
            try:
                if website_active() or self.paused.is_set():
                    self.confirm.pending = None
                    self.in_call = False
                    self.status('Microphone paused' if self.paused.is_set() else 'Website active - desktop on standby')
                    while not self.stopped.wait(.15) and (self.paused.is_set() or website_active()):
                        pass
                    continue
                self.flush()
                with self.stream():
                    self.status('Listening for Hey Friday')
                    while not self.stopped.is_set():
                        if self.paused.is_set() or website_active():
                            break
                        result = self.next_result(2, background=True)
                        if self.paused.is_set() or website_active():
                            break
                        if not result:
                            continue
                        text = result['text']
                        wake = re.match(r'(?:(?:hey|hi|okay|ok) )?friday\b', text)
                        if not (wake or self.in_call):
                            continue
                        if wake:
                            text = text[wake.end():].strip()
                        # Short wake and exit phrases only change the listening state.
                        if command(text) == 'stop':
                            self.execute('stop')
                            self.status('Listening for Friday or Hey Friday')
                            continue
                        if wake and not text:
                            self.in_call = True
                            self.confirm.pending = None
                            self.say(f'Yes {self.next_title()}, how can I help?')
                            continue
                        if not text or not verified(result, profile):
                            self.status('Voice not verified; speak a longer sentence')
                            continue
                        self.in_call = True
                        power = self.confirm.accept(text, time.monotonic())
                        if power:
                            # /t 0 avoids Windows' implicit forced app closure with timed shutdown.
                            self.say('Confirmed. ' + power + ' now.')
                            subprocess.run(['shutdown.exe', '/s' if power == 'shutdown' else '/r', '/t', '0'],
                                           creationflags=CREATE_NO_WINDOW)
                        elif command(text):
                            self.execute(command(text))
                        else:
                            self.chat(text)
                        self.status('Conversation active; say bye to finish')
            except Exception:
                self.status('Microphone unavailable; retrying in 5 seconds')
                self.stopped.wait(5)

    def run(self):
        import pystray
        from PIL import Image
        def pause(icon, item):
            if self.paused.is_set(): self.paused.clear(); self.status('Listening for Hey Friday')
            else: self.paused.set(); self.in_call=False; self.confirm.pending=None; self.status('Microphone paused')
        def quit_app(icon, item):
            self.stopped.set(); self.status('Stopped'); icon.stop()
        self.icon = pystray.Icon('Friday', Image.open(ROOT.parent/'public/friday-icon-192.png'),
            'FRIDAY - Starting', pystray.Menu(
                pystray.MenuItem('Pause microphone', pause, checked=lambda item:self.paused.is_set()),
                pystray.MenuItem('Open Friday', lambda icon,item:webbrowser.open('https://yuva-friday.vercel.app')),
                pystray.MenuItem('Quit', quit_app)))
        threading.Thread(target=self.listen, daemon=True).start()
        self.icon.run()

def main():
    parser=argparse.ArgumentParser(); parser.add_argument('--enroll', action='store_true'); args=parser.parse_args()
    DATA.mkdir(exist_ok=True)
    mutex=ctypes.windll.kernel32.CreateMutexW(None, False, 'Local\\YuvaFridayCompanion')
    if ctypes.windll.kernel32.GetLastError()==183:
        ctypes.windll.user32.MessageBoxW(None,'FRIDAY is already running. Quit it from the tray before enrollment.','FRIDAY',0); return
    try:
        if not args.enroll and not PROFILE.exists():
            ctypes.windll.user32.MessageBoxW(None,'Enroll your voice using the FRIDAY launcher first.','FRIDAY',0); return
        app=Companion()
        if not args.enroll or app.enroll():
            app.run()
    except Exception as error:
        (DATA/'status.json').write_text(json.dumps({'status': 'Startup failed', 'error': type(error).__name__}))
        ctypes.windll.user32.MessageBoxW(None,'FRIDAY could not start. Check the microphone and run setup again.','FRIDAY',0)
    finally:
        ctypes.windll.kernel32.CloseHandle(mutex)

if __name__=='__main__': main()
