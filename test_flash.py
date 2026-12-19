"""Flash starts only its own foreground process and waits for model readiness."""
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import requests

import flash


class FlashServiceTest(unittest.TestCase):
    root = Path("/studio/flash/models")

    def response(self, **info):
        result = Mock(status_code=200)
        result.json.return_value = info
        return result

    def test_waits_through_connection_and_model_warmup(self):
        proc = Mock()
        proc.poll.return_value = None
        with patch("flash.requests.Session") as session, patch("flash.time.sleep") as delay:
            client = session.return_value.__enter__.return_value
            client.get.side_effect = [
                requests.ConnectionError(),
                self.response(models_root=str(self.root), readiness="warming"),
                self.response(models_root=str(self.root), readiness="ready"),
            ]
            flash.wait_for_service(proc, self.root, Mock(), timeout=60)
        self.assertEqual(delay.call_count, 2)
        self.assertEqual(client.get.call_args.args[0], f"http://127.0.0.1:{flash.PORT}/api/startup")
        self.assertFalse(client.trust_env)

    def test_rejects_a_different_model_directory(self):
        proc = Mock()
        proc.poll.return_value = None
        with patch("flash.requests.Session") as session:
            client = session.return_value.__enter__.return_value
            client.get.return_value = self.response(models_root="/different/models", readiness="ready")
            with self.assertRaisesRegex(RuntimeError, "配置先が一致しません"):
                flash.wait_for_service(proc, self.root, Mock(), timeout=60)

    def test_launched_process_failure_is_reported(self):
        proc = Mock(returncode=7)
        proc.poll.return_value = 7
        with self.assertRaisesRegex(RuntimeError, r"終了しました \(7\)"):
            flash.wait_for_service(proc, self.root, Mock(), timeout=60)

    def test_occupied_port_is_preserved(self):
        with patch("flash.socket.socket") as socket, patch("flash.subprocess.Popen") as start:
            socket.return_value.__enter__.return_value.connect_ex.return_value = 0
            with self.assertRaisesRegex(ValueError, "使用中"):
                with flash.flash_service(self.root.parent, Mock()):
                    self.fail("Existing service must be preserved")
        start.assert_not_called()

    def test_only_owned_process_is_stopped(self):
        with patch("flash.socket.socket") as socket, patch("flash.subprocess.Popen") as start, \
             patch("flash.wait_for_service"), patch("flash.stop_child") as stop:
            socket.return_value.__enter__.return_value.connect_ex.return_value = 111
            with flash.flash_service(self.root.parent, Mock()):
                self.assertEqual(start.call_args.args[0][1:], [
                    "serve", "--port", str(flash.PORT), "--models", str(self.root),
                ])
                self.assertTrue(start.call_args.kwargs["start_new_session"])
                stop.assert_not_called()
            stop.assert_called_once_with(start.return_value)

    def test_service_startup_timeout_stops_owned_process(self):
        with patch("flash.socket.socket") as socket, patch("flash.subprocess.Popen") as start, \
             patch("flash.wait_for_service", side_effect=TimeoutError("readiness")), \
             patch("flash.stop_child") as stop:
            socket.return_value.__enter__.return_value.connect_ex.return_value = 111
            with self.assertRaisesRegex(TimeoutError, "readiness"):
                with flash.flash_service(self.root.parent, Mock()):
                    self.fail("Timed out service must never generate")
            stop.assert_called_once_with(start.return_value)


if __name__ == "__main__":
    unittest.main()
