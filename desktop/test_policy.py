import unittest
from policy import PowerConfirmation, command, verified

class PolicyTests(unittest.TestCase):
    def test_commands_are_exact(self):
        self.assertEqual(command('shut down my laptop'), 'shutdown')
        self.assertIsNone(command('do not shut down my laptop'))
        self.assertIsNone(command('shutdown & del files'))

    def test_confirmation_expires_and_is_consumed(self):
        state=PowerConfirmation(); state.request('shutdown', 0)
        self.assertIsNone(state.accept('confirm restart', 1))
        self.assertIsNone(state.accept('confirm shutdown', 2))
        state.request('restart', 10)
        self.assertIsNone(state.accept('confirm restart', 31))
        state.request('shutdown', 40)
        self.assertEqual(state.accept('confirm shutdown', 45), 'shutdown')

    def test_short_or_wrong_speaker_denied(self):
        profile={'vector':[1.0]*128, 'threshold':.25}
        self.assertFalse(verified({'spk':[1.0]*128,'spk_frames':50},profile))
        self.assertFalse(verified({'spk':[-1.0]*128,'spk_frames':300},profile))
        self.assertTrue(verified({'spk':[1.0]*128,'spk_frames':300},profile))
        self.assertFalse(verified({'spk':[float('nan')]*128,'spk_frames':300},profile))

if __name__=='__main__': unittest.main()
