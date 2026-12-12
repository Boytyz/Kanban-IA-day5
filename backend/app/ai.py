import os

from openai import OpenAI

from app.models import AIResult, Board, ChatMessage, to_ai_board

# A free model, so the app works on an OpenRouter account without credits.
# The course's original choice, "openai/gpt-oss-120b", needs purchased credits.
MODEL = "nvidia/nemotron-3.5-super-vl:free"

SYSTEM_PROMPT = """You are the assistant inside a Kanban project management app.
The user's board is given below as JSON: a list of columns, each with its cards in order.

Answer the user in `reply`, briefly and in plain text.

If the user asks you to change the board (create, edit, move or delete cards, or rename
columns), return the complete updated board in `board`. Otherwise set `board` to null.

Rules for an updated board:
- Keep every column, with the same id and in the same order. Only a column's title may change.
- Keep the id of every existing card. Give each new card the id "new".
- The order of the cards in a column is their order on the board.

Board:
"""


def client() -> OpenAI:
    return OpenAI(
        base_url="https://openrouter.ai/api/v1",
        api_key=os.environ["OPENROUTER_API_KEY"],
    )


def chat(board: Board, messages: list[ChatMessage]) -> AIResult:
    completion = client().chat.completions.parse(
        model=MODEL,
        messages=[
            {
                "role": "system",
                "content": SYSTEM_PROMPT + to_ai_board(board).model_dump_json(),
            },
            *[message.model_dump() for message in messages],
        ],
        response_format=AIResult,
        # Only route to providers that enforce the JSON schema.
        extra_body={"provider": {"require_parameters": True}},
    )
    return completion.choices[0].message.parsed
