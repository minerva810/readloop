import io
import json
import tempfile
import unittest
from contextlib import redirect_stderr
from pathlib import Path
from unittest.mock import patch

from ai.analysis.scripts.run import main, metadata


BASE = Path(__file__).resolve().parents[1]
CONFIG = BASE / "configs/openai.json"
INPUT = BASE / "data/samples/input_example.jsonl"


class ModelOverrideTests(unittest.TestCase):
    def test_model_override_reaches_execution_and_metadata(self):
        original = CONFIG.read_bytes()
        for model in (None, "custom-model-id"):
            with self.subTest(model=model), tempfile.TemporaryDirectory() as folder:
                args = ["--config", str(CONFIG), "--input", str(INPUT), "--output", str(Path(folder) / "result.jsonl")]
                if model is not None:
                    args += ["--model", model]
                with patch("ai.analysis.scripts.run.run_experiment", return_value=0) as run:
                    self.assertEqual(main(args), 0)
                selected = run.call_args.args[0]
                expected = model or json.loads(original)["llm"]["model"]
                self.assertEqual(selected.llm.model, expected)
                self.assertEqual(metadata(selected, INPUT)["config"]["llm"]["model"], expected)
        self.assertEqual(CONFIG.read_bytes(), original)

    def test_invalid_override_fails_before_execution(self):
        for args in (["--config", str(CONFIG), str(CONFIG), "--model", "model"],
                     ["--config", str(CONFIG), "--model", " "]):
            with self.subTest(args=args), patch("ai.analysis.scripts.run.run_experiment") as run:
                with redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as error:
                    main([*args, "--input", str(INPUT), "--validate-only"])
                self.assertEqual(error.exception.code, 2)
                run.assert_not_called()
