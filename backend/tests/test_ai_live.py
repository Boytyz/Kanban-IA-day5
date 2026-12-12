"""Tests that call OpenRouter for real. Skipped unless OPENROUTER_API_KEY is set.

Run from backend/ with the key from the project .env:
    uv run --env-file ../.env pytest tests/test_ai_live.py
"""

import os

import pytest

from app import ai
from app.default_board import DEFAULT_BOARD
from app.models import Board, ChatMessage, from_ai_board

pytestmark = pytest.mark.skipif(
    not os.environ.get("OPENROUTER_API_KEY"), reason="OPENROUTER_API_KEY is not set"
)


def test_connectivity_two_plus_two():
    completion = ai.client().chat.completions.create(
        model=ai.MODEL,
        messages=[{"role": "user", "content": "What is 2+2? Answer with the number only."}],
    )
    assert "4" in completion.choices[0].message.content


def test_question_leaves_the_board_alone():
    board = Board.model_validate(DEFAULT_BOARD)
    result = ai.chat(board, [ChatMessage(role="user", content="How many cards are in Done?")])
    assert result.board is None
    assert "2" in result.reply or "two" in result.reply.lower()


def test_model_can_add_a_card():
    board = Board.model_validate(DEFAULT_BOARD)
    result = ai.chat(
        board,
        [ChatMessage(role="user", content='Add a card titled "Call the bank" to Backlog.')],
    )
    updated = from_ai_board(board, result.board)
    backlog = updated.columns[0]
    titles = [updated.cards[card_id].title for card_id in backlog.cardIds]
    assert "Call the bank" in titles
    assert len(updated.cards) == len(board.cards) + 1
