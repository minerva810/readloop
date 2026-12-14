"""Reuse complete validated windows; regenerate incomplete windows in one call."""
import argparse
from pathlib import Path
from ai.analysis.scripts.run import digest


def validate_resume(config, windows, input_path, rows):
    indexed = {}
    for row in rows:
        key = (row["user_id"], row["window_id"])
        if key in indexed:
            raise ValueError("Duplicate saved window")
        meta = row["metadata"]
        if meta["input_sha256"] != digest(input_path.read_bytes()):
            raise ValueError("Saved run input differs from supplied input")
        old = meta["config"]
        for field in ("version", "input_policy", "prompt_language", "batch_analysis"):
            if old.get(field) != getattr(config, field):
                raise ValueError(f"Saved run configuration differs: {field}")
        for field in ("model", "provider"):
            if old["llm"][field] != getattr(config.llm, field):
                raise ValueError(f"Saved run model differs: {field}")
        ids = [r["review_id"] for r in row["review_results"]]
        if len(ids) != len(set(ids)):
            raise ValueError("Duplicate saved review ID")
        indexed[key] = row
    if set(indexed) != {(w.user_id, w.window_id) for w in windows}:
        raise ValueError("Saved user/window IDs differ from supplied input")
    for window in windows:
        saved_ids = {r["review_id"] for r in indexed[(window.user_id, window.window_id)]["review_results"]}
        if saved_ids != {r.review_id for r in window.reviews}:
            raise ValueError("Saved review IDs differ from supplied input")
    return indexed


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, required=True)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--previous", type=Path, required=True)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--validate-only", action="store_true")
    args = parser.parse_args(argv)
    # Compatibility entry point; all execution now goes through run.
    from ai.analysis.scripts.run import main as run_main
    command = ["--config", str(args.config), "--input", str(args.input), "--resume", str(args.previous)]
    if args.output is not None:
        command += ["--output", str(args.output)]
    if args.validate_only:
        command.append("--validate-only")
    return run_main(command)


if __name__ == "__main__":
    raise SystemExit(main())
