"""Export the JSON Schema of every public wire model to `contracts/schema.json`.

    uv run python -m app.contracts.export            # write the file
    uv run python -m app.contracts.export --check    # exit 1 when the committed file is stale

The file is the mirror source for `packages/types/src/ai/`: the NestJS side checks its
TypeScript against it (README: Repository layout). Pydantic is the source of truth. The output
is camelCase (`by_alias`), key-sorted and stable, and a pytest fails when the committed file
no longer matches the models.

Top-level shape (every value in the first six maps is a `{"$ref": "#/$defs/<Name>"}`):

    version         int      bump only when this layout changes
    requests        { name -> ref }      bodies NestJS sends (validation mode)
    responses       { name -> ref }      bodies FastAPI answers (serialization mode)
    events          { eventType -> ref } the full SSE envelope of each event type
    eventPayloads   { eventType -> ref } its `payload` (`workspace.updated`: a `oneOf` of the
                    three ops `upsert_part`, `remove_part`, `set_layout`, told apart by `op`)
    parts           { partType -> ref }  the user-visible part envelopes (live and history)
    partPayloads    { partType -> ref }  their `payload`
    $defs           { name -> JSON Schema }  every model, referenced from the maps above
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

from pydantic import BaseModel
from pydantic.json_schema import JsonSchemaMode, models_json_schema

from app.contracts import conversations as conv
from app.contracts import events as ev
from app.contracts import parts as pt
from app.contracts import runs
from app.contracts.errors import ErrorBody
from app.contracts.health import HealthOut, ReadyOut

SCHEMA_VERSION = 1
SCHEMA_PATH = Path(__file__).resolve().parents[2] / "contracts" / "schema.json"

Model = type[BaseModel]

REQUESTS: dict[str, Model] = {
    "CreateConversationIn": conv.CreateConversationIn,
    "PatchConversationIn": conv.PatchConversationIn,
    "StartRunIn": runs.StartRunIn,
}
RESPONSES: dict[str, Model] = {
    "ConversationOut": conv.ConversationOut,
    "ConversationPage": conv.ConversationPage,
    "ConversationDetail": conv.ConversationDetail,
    "MessageOut": conv.MessageOut,
    "RunStatusOut": runs.RunStatusOut,
    "ErrorBody": ErrorBody,
    "HealthOut": HealthOut,
    "ReadyOut": ReadyOut,
}
EVENTS: dict[str, tuple[Model, Model | None]] = {
    "run.started": (ev.RunStartedEvent, ev.RunStartedPayload),
    "agent.thinking": (ev.AgentThinkingEvent, ev.AgentThinkingPayload),
    "tool.started": (ev.ToolStartedEvent, ev.ToolStartedPayload),
    "tool.completed": (ev.ToolCompletedEvent, ev.ToolCompletedPayload),
    "message.delta": (ev.MessageDeltaEvent, ev.MessageDeltaPayload),
    "workspace.updated": (ev.WorkspaceUpdatedEvent, None),  # payload: one of the three ops
    "approval.required": (ev.ApprovalRequiredEvent, ev.ApprovalRequiredPayload),
    "run.completed": (ev.RunCompletedEvent, ev.RunCompletedPayload),
    "run.failed": (ev.RunFailedEvent, ev.RunFailedPayload),
    "heartbeat": (ev.HeartbeatEvent, ev.HeartbeatPayload),
}
# `workspace.updated` carries one of three ops, told apart by `op`.
WORKSPACE_OPS: dict[str, Model] = {
    "upsert_part": ev.UpsertPartOp,
    "remove_part": ev.RemovePartOp,
    "set_layout": ev.SetLayoutOp,
}
PARTS: dict[str, tuple[Model, Model]] = {
    "text": (pt.TextPart, pt.TextPayload),
    "place_cards": (pt.PlaceCardsPart, pt.PlaceCardsPayload),
    "map": (pt.MapPart, pt.MapPayload),
    "action_proposal": (pt.ActionProposalPart, pt.ActionProposalPayload),
    "clarification": (pt.ClarificationPart, pt.ClarificationPayload),
    "notice": (pt.NoticePart, pt.NoticePayload),
    "error": (pt.ErrorPart, pt.ErrorPayload),
}


def _ref(name: str) -> dict[str, str]:
    return {"$ref": f"#/$defs/{name}"}


def build_schema() -> dict[str, Any]:
    pairs: list[tuple[Model, JsonSchemaMode]] = []
    for model in REQUESTS.values():
        pairs.append((model, "validation"))
    for model in RESPONSES.values():
        pairs.append((model, "serialization"))
    for envelope, payload in EVENTS.values():
        pairs.append((envelope, "serialization"))
        if payload is not None:
            pairs.append((payload, "serialization"))
    for model in WORKSPACE_OPS.values():
        pairs.append((model, "serialization"))
    for part, payload in PARTS.values():
        pairs.append((part, "serialization"))
        pairs.append((payload, "serialization"))

    refs, defs = models_json_schema(pairs, by_alias=True, ref_template="#/$defs/{model}")

    def ref_of(model: Model, mode: JsonSchemaMode) -> dict[str, str]:
        return refs[(model, mode)]

    return {
        "version": SCHEMA_VERSION,
        "requests": {n: ref_of(m, "validation") for n, m in REQUESTS.items()},
        "responses": {n: ref_of(m, "serialization") for n, m in RESPONSES.items()},
        "events": {t: ref_of(e, "serialization") for t, (e, _) in EVENTS.items()},
        "eventPayloads": {
            **{t: ref_of(p, "serialization") for t, (_, p) in EVENTS.items() if p is not None},
            "workspace.updated": {
                "oneOf": [ref_of(m, "serialization") for m in WORKSPACE_OPS.values()],
                "discriminator": {"propertyName": "op"},
            },
        },
        "parts": {t: ref_of(p, "serialization") for t, (p, _) in PARTS.items()},
        "partPayloads": {t: ref_of(p, "serialization") for t, (_, p) in PARTS.items()},
        "$defs": defs["$defs"],
    }


def render() -> str:
    """The exact text of the file: sorted keys, 2-space indent, UTF-8, one trailing newline."""
    return json.dumps(build_schema(), indent=2, sort_keys=True, ensure_ascii=False) + "\n"


def main(argv: list[str]) -> int:
    text = render()
    if "--check" in argv:
        current = SCHEMA_PATH.read_text(encoding="utf-8") if SCHEMA_PATH.exists() else ""
        if current != text:
            sys.stderr.write(
                f"{SCHEMA_PATH} is stale. Run: uv run python -m app.contracts.export\n"
            )
            return 1
        return 0
    SCHEMA_PATH.parent.mkdir(parents=True, exist_ok=True)
    SCHEMA_PATH.write_text(text, encoding="utf-8")
    sys.stdout.write(f"wrote {SCHEMA_PATH}\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
