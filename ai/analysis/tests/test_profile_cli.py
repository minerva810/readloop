import io
import tempfile
import unittest
from contextlib import redirect_stderr
from pathlib import Path
from unittest.mock import patch

from ai.analysis.scripts.profile_summary import main


class ProfileCLITests(unittest.TestCase):
    def test_missing_input_explains_preparation_without_calling_model(self):
        config = Path(__file__).resolve().parents[1] / "configs/qwen3-8b.json"
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            error = io.StringIO()
            with patch("ai.analysis.scripts.profile_summary.JSONClient") as client, redirect_stderr(error):
                with self.assertRaises(SystemExit) as raised:
                    main(["--config", str(config), "--input", str(root / "missing.json"),
                          "--output", str(root / "profile.json")])
                self.assertEqual(raised.exception.code, 2)
                client.assert_not_called()
            self.assertIn("ai.analysis.scripts.prepare_profile_input", error.getvalue())
            self.assertIn("batch_status=ok", error.getvalue())
            self.assertNotIn("Traceback", error.getvalue())
            self.assertFalse((root / "profile.json").exists())
