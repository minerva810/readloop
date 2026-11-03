"""Run one or more LLM configurations on the same input windows."""
import argparse
import hashlib
import json
import platform
import sys
from datetime import datetime, timezone
from importlib.metadata import version
from pathlib import Path
from time import perf_counter
from ai.analysis.core.analyzer import PROMPTS
from ai.analysis.clients.json_client import JSONClient
from ai.analysis.schemas.config import ExperimentConfig
from ai.analysis.data.io import load_windows, load_reviews, read_jsonl
from ai.analysis.core.pipeline import AnalysisPipeline, error_detail


def digest(data):
    return hashlib.sha256(data).hexdigest()


def format_elapsed(seconds):
    total_seconds = int(seconds)
    hours, remainder = divmod(total_seconds, 3600)
    minutes, seconds = divmod(remainder, 60)
    return f"{hours:02d}h {minutes:02d}m {seconds:02d}s"


def metadata(config, input_path):
    code = Path(__file__).resolve().parents[1]
    return {
        "format_version": 2, "experiment": config.name,
        "started_at": datetime.now(timezone.utc).isoformat(),
        "config": config.model_dump(mode="json"),
        "input_sha256": digest(Path(input_path).read_bytes()),
        "python": platform.python_version(), "packages": {"pydantic": version("pydantic")},
        "source_sha256": {str(p.relative_to(code)): digest(p.read_bytes()) for p in sorted(code.rglob("*.py"))},
        "prompt_sha256": {p.name: digest(p.read_bytes()) for p in sorted(PROMPTS.glob("*.txt"))},
        "retries": config.max_retries,
    }


def run_experiment(config, windows, input_path, output_path, input_format="windows", previous=None, resume_path=None):
    # Standalone rows have no user/window identity and never generate a profile.
    experiment_started = perf_counter()
    info = metadata(config, input_path)
    info["input_format"] = input_format
    info["execution_mode"] = "window_once" if input_format == "windows" else "single_review"
    info["retries"] = 0 if input_format == "windows" else config.max_retries
    if resume_path is not None:
        info["resumed_from_sha256"] = digest(resume_path.read_bytes())
    failures = 0
    total_steps = len(windows)
    completed_steps = 0
    previous_progress_width = 0

    def report_progress(stage):
        nonlocal completed_steps, previous_progress_width
        completed_steps += 1
        percentage = completed_steps / total_steps * 100
        bar_width = 24
        filled = completed_steps * bar_width // total_steps
        bar = "#" * filled + "-" * (bar_width - filled)
        message = f"\r{config.name} [{bar}] {percentage:5.1f}% ({completed_steps}/{total_steps}) {stage}"
        sys.stdout.write(message.ljust(max(previous_progress_width, len(message))))
        sys.stdout.flush()
        previous_progress_width = len(message)

    with output_path.open("x", encoding="utf-8") as stream:
        client, setup_error = None, None
        try:
            client = JSONClient(config.llm)
            pipeline = AnalysisPipeline(client, config.prompt_language, config.aggregate_profile,
                                        progress_callback=report_progress, version=config.version, input_policy=config.input_policy, batch_analysis=config.batch_analysis, max_retries=config.max_retries)
        except Exception as exc:
            setup_error = error_detail(exc)
        for window in windows:
            if client is not None:
                client.traces.clear()
            started = perf_counter()
            identity = ({"user_id": window.user_id, "window_id": window.window_id} if input_format == "windows"
                        else {"unit": "review", "review_id": window.review_id})
            sources = window.reviews if input_format == "windows" else [window]
            record = {**identity, "metadata": info, "execution_mode": info["execution_mode"]}
            saved = previous[(window.user_id, window.window_id)] if previous is not None else None
            if saved is not None:
                record.update(previous_metadata=saved["metadata"], previous_llm_calls=saved.get("llm_calls", []))
            if setup_error is not None:
                record.update(status="error", setup_error=setup_error, profile_status="skipped",
                              review_results=[{"review_id": r.review_id, "status": "error", "error": setup_error}
                                              for r in sources])
                if input_format == "windows":
                    record.update(batch_status="error", profile_status="error")
                report_progress(f"{identity}: setup error")
            else:
                record.update(pipeline.analyze(window, previous=saved) if input_format == "windows" else pipeline.analyze_single(window))
            failures += record["status"] == "error"
            record.update(latency_seconds=perf_counter() - started,
                          llm_calls=client.traces if client is not None else [])
            stream.write(json.dumps(record, ensure_ascii=False) + "\n")
            stream.flush()
            print(f"\n{config.name} {identity}: {record['status']}", flush=True)
            print(f"{config.name} 총 소요 시간: {format_elapsed(perf_counter() - experiment_started)}", flush=True)
    return failures


def main(argv=None):
    parser = argparse.ArgumentParser(description="Compare LLMs on same-user seven-review windows")
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--input-format", choices=["windows", "reviews"], default="windows")
    parser.add_argument("--config", type=Path, nargs="+", required=True)
    parser.add_argument("--model", help="Override llm.model (requires exactly one --config)")
    destinations = parser.add_mutually_exclusive_group()
    destinations.add_argument("--output", type=Path, help="Single config output file")
    destinations.add_argument("--output-dir", type=Path, help="One <config.name>.jsonl file per model")
    parser.add_argument("--resume", type=Path, help="Reuse validated results from a previous single-model window run")
    parser.add_argument("--validate-only", action="store_true")
    args = parser.parse_args(argv)
    configs = [ExperimentConfig.model_validate_json(p.read_text(encoding="utf-8-sig")) for p in args.config]
    if args.model is not None:
        if len(configs) != 1:
            parser.error("--model requires exactly one config")
        if not args.model.strip():
            parser.error("--model must not be empty")
        data = configs[0].model_dump()
        data["llm"]["model"] = args.model
        configs = [ExperimentConfig.model_validate(data)]
    windows = load_windows(args.input) if args.input_format == "windows" else load_reviews(args.input)
    if args.input_format == "reviews":
        configs = [c.model_copy(update={"aggregate_profile": False, "batch_analysis": False}) for c in configs]
    if len({c.name.casefold() for c in configs}) != len(configs):
        parser.error("Experiment names must be unique (case-insensitive)")
    if args.output is not None and len(configs) != 1:
        parser.error("Multiple configs require --output-dir")
    previous = None
    if args.resume is not None:
        if len(configs) != 1:
            parser.error("--resume requires exactly one config")
        if args.input_format != "windows":
            parser.error("--resume supports only --input-format windows")
        from ai.analysis.scripts.resume import validate_resume
        previous = validate_resume(configs[0], windows, args.input, read_jsonl(args.resume))
    if args.validate_only:
        count = len(windows) * 7 if args.input_format == "windows" else len(windows)
        print(f"Valid: {len(configs)} model configs, {count} reviews ({args.input_format}). No API calls.")
        return 0
    if args.output is None and args.output_dir is None:
        parser.error("--output or --output-dir is required")
    paths = [args.output] if args.output is not None else [args.output_dir / f"{c.name}.jsonl" for c in configs]
    for path in paths:
        if path.exists():
            parser.error(f"Output already exists: {path}")
    for path in paths:
        path.parent.mkdir(parents=True, exist_ok=True)
    failures = 0
    for config, path in zip(configs, paths):
        failures += run_experiment(config, windows, args.input, path, args.input_format, previous, args.resume)
    return int(failures > 0)


if __name__ == "__main__":
    raise SystemExit(main())
