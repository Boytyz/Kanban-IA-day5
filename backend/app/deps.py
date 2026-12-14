"""Dependencies shared by the routes: the database path and the signed-in user."""

from pathlib import Path
from typing import Annotated

from fastapi import Cookie, Depends, HTTPException, Request

from app import db
from app.models import User

SESSION_COOKIE = "session"


def get_db_path(request: Request) -> Path:
    return request.app.state.db_path


DbPath = Annotated[Path, Depends(get_db_path)]
SessionToken = Annotated[str | None, Cookie(alias=SESSION_COOKIE)]


def get_current_user(db_path: DbPath, token: SessionToken = None) -> User:
    user = db.get_session_user(db_path, token) if token else None
    if user is None:
        raise HTTPException(status_code=401, detail="Not signed in")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def get_admin(user: CurrentUser) -> User:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Only an administrator can do this")
    return user


Admin = Annotated[User, Depends(get_admin)]
