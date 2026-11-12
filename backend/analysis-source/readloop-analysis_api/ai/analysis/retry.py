"""Bounded regeneration with validation feedback; never silently repair model output."""
from pydantic import ValidationError


def generate_validated(client, system, payload, schema, retries=0, validate=None):
    instruction = system
    for attempt in range(retries + 1):
        start = len(client.traces)
        try:
            result = client.generate(instruction, payload, schema)
            if validate:
                validate(result)
            return result
        except (ValueError, ValidationError) as exc:
            for trace in client.traces[start:]:
                trace.update(status="error", error_type=type(exc).__name__, validation_error=str(exc))
            if attempt == retries:
                raise
            instruction = system + "\nYour previous response failed validation: " + str(exc)[:3000] + "\nRegenerate the complete JSON object using the original input. Copy evidence exactly, including punctuation and line breaks. Use only the schema's field names and enum values. Do not repeat items or invent unsupported preferences."
        finally:
            for trace in client.traces[start:]:
                trace["attempt"] = attempt + 1
