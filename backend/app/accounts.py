"""Sign in, the user's own account, and user administration."""

import os
from pathlib import Path

from fastapi import APIRouter, HTTPException, Response

from app import db
from app.deps import SESSION_COOKIE, Admin, CurrentUser, DbPath, SessionToken
from app.models import (
    AdminUserUpdate,
    Credentials,
    PasswordChange,
    Profile,
    ProfileUpdate,
    Registration,
    UserSummary,
)
from app.security import verify_password

router = APIRouter(prefix="/api")


def _start_session(response: Response, db_path: Path, user_id: int) -> None:
    secure = os.environ.get("COOKIE_SECURE", "").lower() in {"1", "true", "yes"}
    response.set_cookie(
        SESSION_COOKIE,
        db.create_session(db_path, user_id),
        httponly=True,
        samesite="lax",
        secure=secure,
    )


def _check_password(db_path: Path, username: str, password: str) -> int | None:
    """Return the user's id if the password is right."""
    found = db.get_password_hash(db_path, username)
    if found and verify_password(password, found[1]):
        return found[0]
    return None


@router.post("/register", status_code=204)
def register(registration: Registration, response: Response, db_path: DbPath) -> None:
    user_id = db.create_user(
        db_path,
        registration.username,
        registration.displayName or registration.username,
        registration.password,
    )
    _start_session(response, db_path, user_id)


@router.post("/login", status_code=204)
def login(credentials: Credentials, response: Response, db_path: DbPath) -> None:
    username = credentials.username.strip().lower()
    user_id = _check_password(db_path, username, credentials.password)
    if user_id is None:
        raise HTTPException(status_code=401, detail="Invalid username or password")
    _start_session(response, db_path, user_id)


@router.post("/logout", status_code=204)
def logout(response: Response, db_path: DbPath, token: SessionToken = None) -> None:
    if token:
        db.delete_session(db_path, token)
    response.delete_cookie(SESSION_COOKIE)


@router.get("/me")
def me(user: CurrentUser) -> Profile:
    return Profile(username=user.username, displayName=user.displayName, role=user.role)


@router.patch("/me", status_code=204)
def update_me(update: ProfileUpdate, user: CurrentUser, db_path: DbPath) -> None:
    db.update_user(db_path, user.username, display_name=update.displayName)


@router.put("/me/password", status_code=204)
def change_password(
    change: PasswordChange, response: Response, user: CurrentUser, db_path: DbPath
) -> None:
    if _check_password(db_path, user.username, change.currentPassword) is None:
        raise HTTPException(status_code=400, detail="The current password is wrong")
    db.update_user(db_path, user.username, password=change.newPassword)
    # The change signed the user out everywhere; sign this browser in again.
    _start_session(response, db_path, user.id)


@router.delete("/me", status_code=204)
def delete_me(response: Response, user: CurrentUser, db_path: DbPath) -> None:
    db.delete_user(db_path, user.username)
    response.delete_cookie(SESSION_COOKIE)


@router.get("/users")
def list_users(admin: Admin, db_path: DbPath) -> list[UserSummary]:
    return db.list_users(db_path)


@router.patch("/users/{username}", status_code=204)
def update_user(username: str, update: AdminUserUpdate, admin: Admin, db_path: DbPath) -> None:
    db.update_user(db_path, username, password=update.password, role=update.role)


@router.delete("/users/{username}", status_code=204)
def delete_user(username: str, admin: Admin, db_path: DbPath) -> None:
    db.delete_user(db_path, username)
