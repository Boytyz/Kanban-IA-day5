import os
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, FastAPI, HTTPException, Request, Response
from fastapi.staticfiles import StaticFiles
from openai import OpenAIError
from pydantic import BaseModel

from app import ai, db
from app.models import Board, ChatRequest, ChatResponse, from_ai_board

USERNAME = "user"
PASSWORD = "password"
SESSION_COOKIE = "session"

router = APIRouter(prefix="/api")


class Credentials(BaseModel):
    username: str
    password: str


class User(BaseModel):
    id: int
    username: str


def get_db_path(request: Request) -> Path:
    return request.app.state.db_path


DbPath = Annotated[Path, Depends(get_db_path)]
SessionToken = Annotated[str | None, Cookie(alias=SESSION_COOKIE)]


def get_current_user(db_path: DbPath, token: SessionToken = None) -> User:
    row = db.get_session_user(db_path, token) if token else None
    if row is None:
        raise HTTPException(status_code=401, detail="Not signed in")
    return User(id=row[0], username=row[1])


CurrentUser = Annotated[User, Depends(get_current_user)]


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.post("/login", status_code=204)
def login(credentials: Credentials, response: Response, db_path: DbPath) -> None:
    if (credentials.username, credentials.password) != (USERNAME, PASSWORD):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    token = db.create_session(db_path, credentials.username)
    response.set_cookie(SESSION_COOKIE, token, httponly=True, samesite="lax")


@router.post("/logout", status_code=204)
def logout(response: Response, db_path: DbPath, token: SessionToken = None) -> None:
    if token:
        db.delete_session(db_path, token)
    response.delete_cookie(SESSION_COOKIE)


@router.get("/me")
def me(user: CurrentUser) -> dict[str, str]:
    return {"username": user.username}


@router.get("/board")
def get_board(user: CurrentUser, db_path: DbPath) -> Board:
    return db.get_board(db_path, user.id)


@router.put("/board", status_code=204)
def put_board(board: Board, user: CurrentUser, db_path: DbPath) -> None:
    db.save_board(db_path, user.id, board)


@router.post("/chat")
def chat(request: ChatRequest, user: CurrentUser, db_path: DbPath) -> ChatResponse:
    if not os.environ.get("OPENROUTER_API_KEY"):
        raise HTTPException(status_code=503, detail="OPENROUTER_API_KEY is not set")

    board = db.get_board(db_path, user.id)
    try:
        result = ai.chat(board, request.messages)
    except (OpenAIError, ValueError) as error:
        raise HTTPException(status_code=502, detail=f"The AI request failed: {error}")

    if result.board is None:
        return ChatResponse(reply=result.reply, board=None)

    try:
        updated = from_ai_board(board, result.board)
    except ValueError as error:
        reply = f"{result.reply}\n\nThe board was not changed: {error}."
        return ChatResponse(reply=reply, board=None)

    db.save_board(db_path, user.id, updated)
    return ChatResponse(reply=result.reply, board=updated)


def create_app() -> FastAPI:
    app = FastAPI(title="Project Management MVP")
    app.state.db_path = Path(os.environ.get("DB_PATH", "data/pm.db"))
    db.init_db(app.state.db_path)
    app.include_router(router)
    static_dir = os.environ.get("STATIC_DIR", "static")
    app.mount("/", StaticFiles(directory=static_dir, html=True), name="static")
    return app
