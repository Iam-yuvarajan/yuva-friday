import unittest
from policy import PowerConfirmation, command, verified

class PolicyTests(unittest.TestCase):
    def test_website_takes_priority_and_releases_microphone(self):
        from companion import Companion
        from unittest.mock import MagicMock, patch
        app = MagicMock(spec=Companion)
        app.stopped = MagicMock()
        app.stopped.wait.return_value = False
        app.paused = MagicMock()
        app.paused.is_set.return_value = False
        app.confirm = PowerConfirmation()
        app.confirm.request('restart', 0)
        app.in_call = True
        with patch('companion.PROFILE') as profile, patch('companion.website_active', side_effect=[True, False, False]):
            profile.read_text.return_value = '{}'
            app.stopped.is_set.side_effect = [False, False, True, True]
            Companion.listen(app)
        self.assertFalse(app.in_call)
        self.assertIsNone(app.confirm.pending)
        app.status.assert_any_call('Website active - desktop on standby')
        app.stream.assert_called_once()
        app.next_result.assert_not_called()

    def test_titles(self):
        from companion import Companion
        from policy import single_title
        app = Companion.__new__(Companion)
        app.last_title = 'Boss'
        self.assertEqual(single_title('Hello Boss Sir!', app.next_title()), 'Hello Sir!')
        self.assertEqual(single_title('Yes, Sir, Boss.', app.next_title()), 'Yes, Boss.')
        self.assertEqual(single_title('Bigg Boss Tamil', app.next_title()), 'Bigg Boss Tamil')

    def test_farewells(self):
        for phrase in ('fine Friday bye', 'oky bye', 'okay bye', 'bye', 'see ya', 'See you!'):
            self.assertEqual(command(phrase), 'stop')
        self.assertIsNone(command('tell me how to say bye'))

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
