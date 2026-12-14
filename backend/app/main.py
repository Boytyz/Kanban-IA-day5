import os
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app import accounts, boards, db


def create_app() -> FastAPI:
    app = FastAPI(title="Kanban Studio")
    app.state.db_path = Path(os.environ.get("DB_PATH", "data/pm.db"))
    db.init_db(app.state.db_path)

    @app.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.exception_handler(db.NotFound)
    def not_found(request: Request, error: db.NotFound) -> JSONResponse:
        return JSONResponse(status_code=404, content={"detail": str(error)})

    @app.exception_handler(db.Conflict)
    def conflict(request: Request, error: db.Conflict) -> JSONResponse:
        return JSONResponse(status_code=409, content={"detail": str(error)})

    app.include_router(accounts.router)
    app.include_router(boards.router)
    static_dir = os.environ.get("STATIC_DIR", "static")
    app.mount("/", StaticFiles(directory=static_dir, html=True), name="static")
    return app
