from typing import Literal
from uuid import uuid4

from pydantic import BaseModel, model_validator


class Card(BaseModel):
    id: str
    title: str
    details: str


class Column(BaseModel):
    id: str
    title: str
    cardIds: list[str]


class Board(BaseModel):
    """The board as stored in the database and exchanged with the frontend."""

    columns: list[Column]
    cards: dict[str, Card]

    @model_validator(mode="after")
    def cards_match_columns(self) -> "Board":
        placed = [card_id for column in self.columns for card_id in column.cardIds]
        keys_match_ids = all(key == card.id for key, card in self.cards.items())
        if sorted(placed) != sorted(self.cards) or not keys_match_ids:
            raise ValueError("every card must be in exactly one column")
        return self


class AIColumn(BaseModel):
    id: str
    title: str
    cards: list[Card]


class AIBoard(BaseModel):
    """The board as shown to and returned by the AI: cards nested in columns.

    Nesting makes an inconsistent board impossible to express, and avoids
    free-form object keys, which strict Structured Outputs do not allow.
    """

    columns: list[AIColumn]


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    messages: list[ChatMessage]


class AIResult(BaseModel):
    """The Structured Output requested from the model."""

    reply: str
    board: AIBoard | None


class ChatResponse(BaseModel):
    reply: str
    board: Board | None


def to_ai_board(board: Board) -> AIBoard:
    return AIBoard(
        columns=[
            AIColumn(
                id=column.id,
                title=column.title,
                cards=[board.cards[card_id] for card_id in column.cardIds],
            )
            for column in board.columns
        ]
    )


def from_ai_board(current: Board, ai_board: AIBoard) -> Board:
    """Convert the AI's board back, keeping columns fixed and assigning ids to new cards."""
    if [c.id for c in ai_board.columns] != [c.id for c in current.columns]:
        raise ValueError("columns cannot be added, removed or reordered")

    cards: dict[str, Card] = {}
    columns: list[Column] = []
    for ai_column in ai_board.columns:
        card_ids = []
        for card in ai_column.cards:
            is_existing = card.id in current.cards
            card_id = card.id if is_existing else f"card-{uuid4().hex[:8]}"
            if card_id in cards:
                raise ValueError(f"card {card_id} appears more than once")
            cards[card_id] = Card(id=card_id, title=card.title, details=card.details)
            card_ids.append(card_id)
        columns.append(Column(id=ai_column.id, title=ai_column.title, cardIds=card_ids))
    return Board(columns=columns, cards=cards)
