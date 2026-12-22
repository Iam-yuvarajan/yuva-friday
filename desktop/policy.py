"""Local command parsing. Transcripts and model output never become shell code."""
import math
import re

def distance(a, b):
    if len(a) != len(b) or not a:
        return 1.0
    norm = math.sqrt(sum(x*x for x in a) * sum(x*x for x in b))
    return 1 - sum(x*y for x, y in zip(a, b))/norm if norm else 1.0

def verified(result, profile):
    vector = result.get('spk', [])
    return (result.get('spk_frames', 0) >= 100 and len(vector) == 128
            and all(math.isfinite(x) for x in vector)
            and distance(vector, profile['vector']) <= profile['threshold'])

def normalized(text):
    return re.sub(r'[^a-z ]', '', text.lower()).strip()

def command(text):
    text = normalized(text)
    commands = {
        'shutdown': ['shut down', 'shutdown', 'shut down my laptop', 'shut down the laptop'],
        'restart': ['restart', 'restart my laptop', 'restart the laptop'],
        'lock': ['lock my laptop', 'lock the laptop', 'lock screen'],
        'cancel': ['cancel shutdown', 'cancel restart', 'cancel', 'abort shutdown'],
        'browser': ['open browser', 'open friday'],
        'calculator': ['open calculator'],
        'notepad': ['open notepad'],
        'stop': ['stop listening', 'go to sleep', 'goodbye friday'],
    }
    return next((key for key, phrases in commands.items() if text in phrases), None)

class PowerConfirmation:
    def __init__(self):
        self.pending = None

    def request(self, action, now):
        self.pending = (action, now + 20)

    def accept(self, text, now):
        pending, self.pending = self.pending, None
        if pending and now <= pending[1] and normalized(text) == 'confirm ' + pending[0]:
            return pending[0]
        return None
