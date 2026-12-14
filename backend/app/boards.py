"""Boards: listing, content, sharing, activity and the AI chat."""

import logging
import os
from pathlib import Path

from fastapi import APIRouter, HTTPException
from openai import OpenAIError

from app import ai, db, templates
from app.deps import CurrentUser, DbPath
from app.models import (
    Activity,
    BoardCreate,
    BoardDetail,
    BoardMetaUpdate,
    BoardRole,
    BoardSave,
    BoardSummary,
    BoardVersion,
    ChatRequest,
    ChatResponse,
    MemberUpdate,
    Template,
    User,
    describe_changes,
    from_ai_board,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api")

_RANK = {"viewer": 0, "editor": 1, "owner": 2}


def _open(db_path: Path, board_id: int, user: User, need: BoardRole = "viewer") -> db.BoardRecord:
    """Return the board if the user may use it at the `need` level."""
    record = db.get_board(db_path, board_id, user.id)
    if record is None:
        raise HTTPException(status_code=404, detail="Board not found")
    if _RANK[record.role] < _RANK[need]:
        raise HTTPException(status_code=403, detail="Your role on this board does not allow this")
    return record


def _detail(db_path: Path, record: db.BoardRecord) -> BoardDetail:
    return BoardDetail(
        id=record.id,
        name=record.name,
        description=record.description,
        role=record.role,
        version=record.version,
        members=db.list_members(db_path, record.id),
        board=record.board,
    )


@router.get("/templates")
def list_templates(user: CurrentUser) -> list[Template]:
    return templates.list_templates()


@router.get("/boards")
def list_boards(user: CurrentUser, db_path: DbPath) -> list[BoardSummary]:
    return db.list_boards(db_path, user.id)


@router.post("/boards", status_code=201)
def create_board(create: BoardCreate, user: CurrentUser, db_path: DbPath) -> BoardDetail:
    board = templates.build(create.template)
    if board is None:
        raise HTTPException(status_code=422, detail="Unknown template")
    board_id = db.create_board(db_path, user.id, create.name, create.description, board)
    db.log_activity(db_path, board_id, user.displayName, "Created the board")
    return _detail(db_path, db.get_board(db_path, board_id, user.id))


@router.get("/boards/{board_id}")
def get_board(board_id: int, user: CurrentUser, db_path: DbPath) -> BoardDetail:
    return _detail(db_path, _open(db_path, board_id, user))


@router.put("/boards/{board_id}")
def save_board(board_id: int, save: BoardSave, user: CurrentUser, db_path: DbPath) -> BoardVersion:
    record = _open(db_path, board_id, user, "editor")
    version = db.save_board(
        db_path,
        board_id,
        save.board,
        save.version,
        user.displayName,
        describe_changes(record.board, save.board),
    )
    if version is None:
        raise HTTPException(status_code=409, detail="This board was changed by someone else")
    return BoardVersion(version=version)


@router.patch("/boards/{board_id}", status_code=204)
def update_board(
    board_id: int, update: BoardMetaUpdate, user: CurrentUser, db_path: DbPath
) -> None:
    record = _open(db_path, board_id, user, "owner")
    db.update_board_meta(db_path, board_id, update.name, update.description)
    if update.name is not None and update.name != record.name:
        db.log_activity(
            db_path, board_id, user.displayName, f'Renamed the board to "{update.name}"'
        )


@router.delete("/boards/{board_id}", status_code=204)
def delete_board(board_id: int, user: CurrentUser, db_path: DbPath) -> None:
    _open(db_path, board_id, user, "owner")
    db.delete_board(db_path, board_id)


@router.post("/boards/{board_id}/duplicate", status_code=201)
def duplicate_board(board_id: int, user: CurrentUser, db_path: DbPath) -> BoardDetail:
    """Copy a board the user can see into a new board that they own."""
    record = _open(db_path, board_id, user)
    copy_id = db.create_board(
        db_path, user.id, f"{record.name} (copy)", record.description, record.board
    )
    db.log_activity(db_path, copy_id, user.displayName, f'Copied the board from "{record.name}"')
    return _detail(db_path, db.get_board(db_path, copy_id, user.id))


@router.put("/boards/{board_id}/members/{username}", status_code=204)
def set_member(
    board_id: int, username: str, update: MemberUpdate, user: CurrentUser, db_path: DbPath
) -> None:
    _open(db_path, board_id, user, "owner")
    username = username.lower()
    if username == user.username:
        raise HTTPException(status_code=409, detail="You already own this board")
    db.set_member(db_path, board_id, username, update.role)
    db.log_activity(
        db_path, board_id, user.displayName, f"Shared the board with {username} as {update.role}"
    )


@router.delete("/boards/{board_id}/members/{username}", status_code=204)
def remove_member(board_id: int, username: str, user: CurrentUser, db_path: DbPath) -> None:
    """The owner can remove anyone; a member can remove themselves to leave the board."""
    username = username.lower()
    record = _open(db_path, board_id, user, "viewer" if username == user.username else "owner")
    if username == user.username and record.role == "owner":
        raise HTTPException(status_code=409, detail="The owner cannot leave the board")
    db.remove_member(db_path, board_id, username)
    db.log_activity(db_path, board_id, user.displayName, f"Removed {username} from the board")


@router.get("/boards/{board_id}/activity")
def list_activity(board_id: int, user: CurrentUser, db_path: DbPath) -> list[Activity]:
    _open(db_path, board_id, user)
    return db.list_activity(db_path, board_id)


@router.post("/boards/{board_id}/chat")
def chat(board_id: int, request: ChatRequest, user: CurrentUser, db_path: DbPath) -> ChatResponse:
    if not os.environ.get("OPENROUTER_API_KEY"):
        raise HTTPException(status_code=503, detail="OPENROUTER_API_KEY is not set")

    record = _open(db_path, board_id, user)
    try:
        result = ai.chat(record.board, request.messages, db.list_members(db_path, board_id))
    except OpenAIError:
        logger.exception("OpenRouter call failed")
        raise HTTPException(status_code=502, detail="The AI request failed.")
    except ValueError:
        logger.exception("AI returned no structured result")
        raise HTTPException(status_code=502, detail="The AI did not return a valid response.")

    def unchanged(reason: str) -> ChatResponse:
        reply = f"{result.reply}\n\nThe board was not changed: {reason}."
        return ChatResponse(reply=reply, board=None, version=record.version)

    if result.board is None:
        return ChatResponse(reply=result.reply, board=None, version=record.version)
    if record.role == "viewer":
        return unchanged("you can only view this board")
    try:
        updated = from_ai_board(record.board, result.board)
    except ValueError as error:
        return unchanged(str(error))

    version = db.save_board(
        db_path,
        board_id,
        updated,
        record.version,
        f"Assistant (asked by {user.displayName})",
        describe_changes(record.board, updated),
    )
    if version is None:
        return unchanged("it was edited while the assistant was working")
    return ChatResponse(reply=result.reply, board=updated, version=version)
