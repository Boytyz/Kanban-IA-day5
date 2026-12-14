"""Tests that call OpenRouter for real. Skipped unless OPENROUTER_API_KEY is set.

Run from backend/ with the key from the project .env:
    uv run --env-file ../.env pytest tests/test_ai_live.py
"""

import os

import pytest

from app import ai, templates
from app.models import ChatMessage, Member, from_ai_board

pytestmark = pytest.mark.skipif(
    not os.environ.get("OPENROUTER_API_KEY"), reason="OPENROUTER_API_KEY is not set"
)

MEMBERS = [Member(username="user", displayName="User", role="owner")]


def test_connectivity_two_plus_two():
    completion = ai.client().chat.completions.create(
        model=ai.MODEL,
        messages=[{"role": "user", "content": "What is 2+2? Answer with the number only."}],
    )
    assert "4" in completion.choices[0].message.content


def test_question_leaves_the_board_alone():
    board = templates.build("welcome")
    result = ai.chat(
        board, [ChatMessage(role="user", content="How many cards are in Done?")], MEMBERS
    )
    assert result.board is None
    assert "1" in result.reply or "one" in result.reply.lower()


def test_model_can_add_a_card():
    board = templates.build("welcome")
    result = ai.chat(
        board,
        [
            ChatMessage(
                role="user",
                content='Add an urgent card titled "Call the bank" to the first column.',
            )
        ],
        MEMBERS,
    )
    updated = from_ai_board(board, result.board)
    added = [
        updated.cards[card_id]
        for card_id in updated.columns[0].cardIds
        if updated.cards[card_id].title == "Call the bank"
    ]
    assert len(added) == 1
    assert added[0].priority == "urgent"
    assert len(updated.cards) == len(board.cards) + 1
