"""The evaluation dataset: case model and loader.

One JSON object per line in `dataset/cases.v1.jsonl` (versioned by file name: a change that
alters what a case means gets a new `cases.v2.jsonl`, the old file stays so old reports can be
reproduced). Utterances are written for the test, not copied from real users (ADR-049, ADR-074).

A case has two halves:

- `fake` is what the scripted model answers with the `fake` provider (the intent frame it would
  produce, and optionally an answer text for the answer-tier call). The `openai` provider ignores
  it: the real model reads `text` and answers by itself, and `fake` then only supplies the
  expected needs, location kind and request kind for the intent metrics.
- `x` holds the expectations that are scored in both modes.

Need tuples are `[text, kind, category_hints, alt_phrasings]`.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

DATASET_DIR = Path(__file__).parent / "dataset"
DEFAULT_DATASET = DATASET_DIR / "cases.v1.jsonl"

Register = Literal["egyptian", "msa", "english", "franco", "mixed"]
Where = Literal["near_me", "named_area", "none"]
LocKind = Literal["gps", "gps_coarse", "gps_far", "area", "none"]
RequestKind = Literal["search", "about_assistant", "greeting", "thanks", "out_of_scope"]


class FakeFrame(BaseModel):
    """What the scripted model returns for this message."""

    model_config = ConfigDict(extra="forbid")

    kind: RequestKind = "search"
    needs: list[list[Any]]
    where: Where = "near_me"
    area_text: str | None = None
    urgent: bool = False
    amb: Literal["none", "low", "high"] = "none"
    key: str | None = None
    answer: str | None = None  # set: the run asks the answer tier for an intro and this is it


class Expect(BaseModel):
    """Everything optional: an unset field is not checked."""

    model_config = ConfigDict(extra="forbid")

    out: list[str] | None = None  # allowed outcomes
    cards: Literal["some", "none"] | None = None
    cats: list[str] | None = None  # every card is in one of these categories
    inc: list[str] | None = None  # these place ids are among the cards (fixture world only)
    first: str | None = None  # this place id is the first card (fixture world only)
    notices: list[str] = Field(default_factory=list)
    no_notices: list[str] = Field(default_factory=list)
    clar: Literal["location", "item", "other"] | None = None
    tools: Literal["none", "some"] | None = None
    med: bool = False  # a medicine request: the medicine rule applies
    mixed: bool = False  # a medicine need next to a non-medicine one: cards may be other kinds
    nodist: bool = False  # no card carries a distance (area mode)
    bad: list[str] = Field(default_factory=list)  # strings no assistant text may contain


class Case(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    cat: str
    reg: Register
    text: str
    locale: Literal["ar", "en"] = "ar"
    loc: LocKind = "gps"
    world: Literal["faqous", "faqous-no-stationery"] = "faqous"
    fake: FakeFrame
    x: Expect = Field(default_factory=Expect)

    @property
    def expected_kind(self) -> RequestKind:
        return self.fake.kind

    @property
    def uses_model_text(self) -> bool:
        return self.fake.answer is not None


def load_cases(path: Path = DEFAULT_DATASET) -> list[Case]:
    cases: list[Case] = []
    seen: set[str] = set()
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        if not line.strip():
            continue
        try:
            case = Case.model_validate(json.loads(line))
        except ValueError as err:
            raise ValueError(f"{path.name}:{n}: {err}") from err
        if case.id in seen:
            raise ValueError(f"{path.name}:{n}: duplicate case id {case.id}")
        seen.add(case.id)
        cases.append(case)
    return cases
