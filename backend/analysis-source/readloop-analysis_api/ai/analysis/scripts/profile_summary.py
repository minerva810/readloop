"""Update a user's natural-language profile from a saved batch summary."""
import argparse
import json
from pathlib import Path
from ai.analysis.core.analyzer import PROMPTS
from ai.analysis.clients.json_client import JSONClient
from ai.analysis.schemas.config import ExperimentConfig
from ai.analysis.schemas.output_schema import ProfileUpdateInput, ProfileSummary, NaturalLanguageProfile, PreferenceProfile
from ai.analysis.scripts.run import metadata
from ai.analysis.core.analyzer import generate_validated


def aggregate(window, reviews, client, language, schema=PreferenceProfile, prompt_name="aggregate", max_retries=0):
    if [r.review_id for r in reviews] != [r.review_id for r in window.reviews]:
        raise ValueError("Aggregation requires all seven reviews in input order")
    system = (PROMPTS / f"{prompt_name}_{language}.txt").read_text(encoding="utf-8")
    payload = {"reviews": [
        {"review_id": source.review_id, "review": source.review, "analysis": analysis.model_dump(mode="json")}
        for source, analysis in zip(window.reviews, reviews)
    ]}
    return generate_validated(client, system, payload, schema, max_retries)


def update_profile(source, client, language="ko", max_retries=0):
    source = ProfileUpdateInput.model_validate(source)
    system = (PROMPTS / f"profile_{language}.txt").read_text(encoding="utf-8")
    payload = {
        "existing_profile": source.existing_profile.summary if source.existing_profile else None,
        "batch_summary": source.batch_summary.model_dump(mode="json"),
    }
    trace_start = len(client.traces)
    result = generate_validated(client, system, payload, ProfileSummary, max_retries)
    for trace in client.traces[trace_start:]:
        trace["stage"] = "profile_summary"
    return NaturalLanguageProfile(user_id=source.user_id, summary=result.summary)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, required=True)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--validate-only", action="store_true")
    args = parser.parse_args(argv)
    if not args.input.is_file():
        parser.error(
            f"Profile input file not found: {args.input}. "
            "Create it first with: python -m ai.analysis.scripts.prepare_profile_input "
            f'--input <successful-analysis.jsonl> --output "{args.input}". '
            "The analysis must have batch_status=ok. New window runs already include profile; "
            "this separate command is only needed for saved batch summaries."
        )
    config = ExperimentConfig.model_validate_json(args.config.read_text(encoding="utf-8-sig"))
    source = ProfileUpdateInput.model_validate_json(args.input.read_text(encoding="utf-8-sig"))
    if args.validate_only:
        print("Valid profile update input and config. No API calls.")
        return 0
    if args.output is None:
        parser.error("--output is required")
    if args.output.exists():
        parser.error(f"Output already exists: {args.output}")
    client = JSONClient(config.llm)
    profile = update_profile(source, client, config.prompt_language, config.max_retries)
    result = {"profile": profile.model_dump(mode="json"),
              "metadata": metadata(config, args.input), "llm_calls": client.traces}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("x", encoding="utf-8") as stream:
        stream.write(json.dumps(result, ensure_ascii=False) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
