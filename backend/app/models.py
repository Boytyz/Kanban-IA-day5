from datetime import date
from typing import Annotated, Literal
from uuid import uuid4

from pydantic import BaseModel, StringConstraints, model_validator

Priority = Literal["none", "low", "medium", "high", "urgent"]
UserRole = Literal["admin", "member"]
BoardRole = Literal["owner", "editor", "viewer"]
MemberRole = Literal["editor", "viewer"]

# Stored in lower case. The pattern is checked before the conversion, so it allows capitals.
Username = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        to_lower=True,
        min_length=3,
        max_length=30,
        pattern=r"^[A-Za-z0-9_.-]+$",
    ),
]
Password = Annotated[str, StringConstraints(min_length=8, max_length=200)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


class ChecklistItem(BaseModel):
    id: str
    text: str
    done: bool = False


class Card(BaseModel):
    id: str
    title: str
    details: str = ""
    priority: Priority = "none"
    dueDate: date | None = None
    labels: list[str] = []
    assignee: str | None = None
    checklist: list[ChecklistItem] = []


class Column(BaseModel):
    id: str
    title: str
    cardIds: list[str]
    wipLimit: int | None = None
    # Cards in a done column count as finished.
    done: bool = False


class Board(BaseModel):
    """The board as stored in the database and exchanged with the frontend."""

    columns: list[Column]
    cards: dict[str, Card]

    @model_validator(mode="after")
    def cards_match_columns(self) -> "Board":
        column_ids = [column.id for column in self.columns]
        if len(set(column_ids)) != len(column_ids):
            raise ValueError("column ids must be unique")
        placed = [card_id for column in self.columns for card_id in column.cardIds]
        keys_match_ids = all(key == card.id for key, card in self.cards.items())
        if sorted(placed) != sorted(self.cards) or not keys_match_ids:
            raise ValueError("every card must be in exactly one column")
        return self


# --- Users -----------------------------------------------------------------


class User(BaseModel):
    id: int
    username: str
    displayName: str
    role: UserRole


class Credentials(BaseModel):
    username: str
    password: str


class Registration(BaseModel):
    username: Username
    password: Password
    displayName: Name | None = None


class ProfileUpdate(BaseModel):
    displayName: Name


class PasswordChange(BaseModel):
    currentPassword: str
    newPassword: Password


class Profile(BaseModel):
    username: str
    displayName: str
    role: UserRole


class UserSummary(Profile):
    createdAt: str
    boardCount: int


class AdminUserUpdate(BaseModel):
    role: UserRole | None = None
    password: Password | None = None


# --- Boards ----------------------------------------------------------------


class Member(BaseModel):
    username: str
    displayName: str
    role: BoardRole


class BoardSummary(BaseModel):
    id: int
    name: str
    description: str
    role: BoardRole
    owner: str
    columnCount: int
    cardCount: int
    doneCount: int
    updatedAt: str


class BoardDetail(BaseModel):
    id: int
    name: str
    description: str
    role: BoardRole
    version: int
    members: list[Member]
    board: Board


class BoardCreate(BaseModel):
    name: Name
    description: str = ""
    template: str = "basic"


class BoardMetaUpdate(BaseModel):
    name: Name | None = None
    description: str | None = None


class BoardSave(BaseModel):
    """A board together with the version it was edited from."""

    board: Board
    version: int


class BoardVersion(BaseModel):
    version: int


class MemberUpdate(BaseModel):
    role: MemberRole


class Template(BaseModel):
    id: str
    name: str
    description: str
    columns: list[str]


class Activity(BaseModel):
    actor: str
    message: str
    createdAt: str


# --- AI chat ---------------------------------------------------------------


class AICard(BaseModel):
    id: str
    title: str
    details: str
    priority: Priority
    dueDate: str | None
    labels: list[str]
    assignee: str | None


class AIColumn(BaseModel):
    id: str
    title: str
    done: bool
    cards: list[AICard]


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
    version: int


def to_ai_board(board: Board) -> AIBoard:
    return AIBoard(
        columns=[
            AIColumn(
                id=column.id,
                title=column.title,
                done=column.done,
                cards=[
                    AICard(
                        id=card.id,
                        title=card.title,
                        details=card.details,
                        priority=card.priority,
                        dueDate=card.dueDate.isoformat() if card.dueDate else None,
                        labels=card.labels,
                        assignee=card.assignee,
                    )
                    for card in (board.cards[card_id] for card_id in column.cardIds)
                ],
            )
            for column in board.columns
        ]
    )


def _new_id(prefix: str) -> str:
    return f"{prefix}-{uuid4().hex[:8]}"


def from_ai_board(current: Board, ai_board: AIBoard) -> Board:
    """Convert the AI's board back.

    Columns and cards the board already has keep their id (and what the AI does
    not see: card limits and checklists); anything else gets a new id.
    """
    current_columns = {column.id: column for column in current.columns}
    cards: dict[str, Card] = {}
    columns: list[Column] = []
    seen_columns: set[str] = set()
    for ai_column in ai_board.columns:
        existing_column = current_columns.get(ai_column.id)
        column_id = ai_column.id if existing_column else _new_id("col")
        if column_id in seen_columns:
            raise ValueError(f"column {column_id} appears more than once")
        seen_columns.add(column_id)

        card_ids = []
        for ai_card in ai_column.cards:
            existing_card = current.cards.get(ai_card.id)
            card_id = ai_card.id if existing_card else _new_id("card")
            if card_id in cards:
                raise ValueError(f"card {card_id} appears more than once")
            cards[card_id] = Card(
                **ai_card.model_dump(exclude={"id"}),
                id=card_id,
                checklist=existing_card.checklist if existing_card else [],
            )
            card_ids.append(card_id)
        columns.append(
            Column(
                id=column_id,
                title=ai_column.title,
                cardIds=card_ids,
                wipLimit=existing_column.wipLimit if existing_column else None,
                done=ai_column.done,
            )
        )
    return Board(columns=columns, cards=cards)


def describe_changes(old: Board, new: Board) -> list[str]:
    """Say in plain words what changed between two versions of a board."""
    changes: list[str] = []
    old_columns = {column.id: column for column in old.columns}
    new_columns = {column.id: column for column in new.columns}
    old_place = {card_id: column for column in old.columns for card_id in column.cardIds}
    new_place = {card_id: column for column in new.columns for card_id in column.cardIds}

    for column_id, column in new_columns.items():
        previous = old_columns.get(column_id)
        if previous is None:
            changes.append(f'Added the column "{column.title}"')
        elif previous.title != column.title:
            changes.append(f'Renamed the column "{previous.title}" to "{column.title}"')
    for column_id, column in old_columns.items():
        if column_id not in new_columns:
            changes.append(f'Deleted the column "{column.title}"')
    kept = [column_id for column_id in old_columns if column_id in new_columns]
    if kept != [column_id for column_id in new_columns if column_id in old_columns]:
        changes.append("Reordered the columns")

    for card_id, card in new.cards.items():
        previous = old.cards.get(card_id)
        column = new_place[card_id]
        if previous is None:
            changes.append(f'Added "{card.title}" to "{column.title}"')
            continue
        if old_place[card_id].id != column.id:
            changes.append(
                f'Moved "{card.title}" from "{old_place[card_id].title}" to "{column.title}"'
            )
        if previous != card:
            changes.append(f'Updated "{card.title}"')
    for card_id, card in old.cards.items():
        if card_id not in new.cards:
            changes.append(f'Deleted "{card.title}"')
    return changes
