import logging
import os
from datetime import date

from openai import OpenAI

from app.models import AIResult, Board, ChatMessage, Member, to_ai_board

logger = logging.getLogger(__name__)

# A free model, so the app works on an OpenRouter account without credits.
# The course's original choice, "openai/gpt-oss-120b", needs purchased credits.
MODEL = "nvidia/nemotron-3.5-super-vl:free"

SYSTEM_PROMPT = """You are the assistant inside a Kanban project management app.
The user's board is given below as JSON: a list of columns, each with its cards in order.

Answer the user in `reply`, briefly, in plain text and in the user's language.

If the user asks you to change the board (create, edit, move or delete cards; add, rename,
reorder or delete columns), return the complete updated board in `board`. Otherwise set
`board` to null.

Rules for an updated board:
- Keep the id of every existing column and card. Give each new column or card the id "new".
- The order of the columns, and of the cards in a column, is their order on the board.
- A column with `done` set to true holds finished work. Keep `done` as it is unless the
  user asks to change it; a new column is not done unless the user says so.
- A card has a `priority` ("none", "low", "medium", "high" or "urgent"), a `dueDate`
  ("YYYY-MM-DD" or null), `labels` (a list of short words) and an `assignee` (the username
  of a board member, or null). Keep them as they are unless the user asks for a change.
  For a new card use "none", null, [] and null unless the user says otherwise.
"""


def client() -> OpenAI:
    return OpenAI(
        base_url="https://openrouter.ai/api/v1",
        api_key=os.environ["OPENROUTER_API_KEY"],
    )


def system_prompt(board: Board, members: list[Member]) -> str:
    people = ", ".join(f"{member.username} ({member.displayName})" for member in members)
    return (
        f"{SYSTEM_PROMPT}\nToday is {date.today().isoformat()}.\n"
        f"Board members: {people}.\n\nBoard:\n{to_ai_board(board).model_dump_json()}"
    )


def chat(board: Board, messages: list[ChatMessage], members: list[Member]) -> AIResult:
    completion = client().chat.completions.parse(
        model=MODEL,
        messages=[
            {"role": "system", "content": system_prompt(board, members)},
            *[message.model_dump() for message in messages],
        ],
        response_format=AIResult,
        # Only route to providers that enforce the JSON schema.
        extra_body={"provider": {"require_parameters": True}},
    )
    message = completion.choices[0].message
    if message.parsed is None:
        # Happens on a refusal or when no provider can honour the schema.
        logger.warning("AI did not return a structured result (refusal=%r)", message.refusal)
        raise ValueError(message.refusal or "the model did not return a structured board")
    return message.parsed
