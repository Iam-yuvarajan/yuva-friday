"""Local command parsing. Transcripts and model output never become shell code."""
import math
import re

def single_title(text, title):
    return re.sub(r'(^|^(?:hello|hi|yes|okay|sure|welcome back|of course)[, ]+|,\s+)(?:\*{0,2}(?:boss|sir)\*{0,2})(?:[, ]+\*{0,2}(?:boss|sir)\*{0,2})*(?=[,.!?:]|$| (?:how|what|would|can|I|here)\b)',
                  lambda match: match[1] + title, text, flags=re.I)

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
    if re.fullmatch(r'(?:(?:fine|ok|oky|okay) )?(?:friday )?(?:bye(?: bye)?|good ?bye|see (?:ya|you))(?: friday)?', text):
        return 'stop'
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
