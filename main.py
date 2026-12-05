"""
Bright piercing — backend прототипа.

Запуск:
    export BOT_TOKEN=...        # токен бота из BotFather
    uvicorn main:app --reload

Что делает:
  * принимает initData из мини-аппа и проверяет подпись (HMAC-SHA256)
  * выдаёт собственный подписанный токен сессии — initData дальше не нужен
  * отдаёт каталог услуг с прайсом обоих мастеров
  * ведёт трекеры заживления в SQLite
"""
import os
import time

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

import auth
import db
import healing

BASE = os.path.dirname(os.path.abspath(__file__))
ALLOW_DEMO = os.getenv("ALLOW_DEMO", "1") == "1"  # в проде выключить

app = FastAPI(title="Bright piercing API", version="0.1.0", docs_url=None, redoc_url=None)
db.init()


@app.on_event("startup")
def _load_services():
    import json
    with open(os.path.join(BASE, "services.json"), encoding="utf-8") as f:
        app.state.services = json.load(f)


# ---------------------------------------------------------------- авторизация

class AuthIn(BaseModel):
    init_data: str


class UserOut(BaseModel):
    id: int
    first_name: str
    username: str


def current_user(authorization: str = Header(default="")) -> dict:
    token = authorization.removeprefix("Bearer ").strip()
    tg_id = auth.read_token(token) if token else None
    if not tg_id:
        raise HTTPException(401, "unauthorized")
    with db.connect() as conn:
        row = conn.execute("SELECT * FROM users WHERE tg_id = ?", (tg_id,)).fetchone()
    if not row:
        raise HTTPException(401, "user not found")
    return {"id": row["id"], "tg_id": row["tg_id"],
            "first_name": row["first_name"], "username": row["username"]}


@app.post("/api/auth")
def auth_endpoint(body: AuthIn):
    data = auth.validate_init_data(body.init_data)
    if not data:
        raise HTTPException(401, "invalid init data")
    user = data.get("user") or {}
    if "id" not in user:
        raise HTTPException(401, "no user in init data")
    row = db.upsert_user(user["id"], user.get("first_name", ""), user.get("username", ""))
    return {
        "token": auth.issue_token(row["tg_id"]),
        "user": {"id": row["id"], "first_name": row["first_name"],
                 "username": row["username"]},
    }


@app.post("/api/demo")
def demo_login():
    """Вход без Telegram — только для локального просмотра."""
    if not ALLOW_DEMO:
        raise HTTPException(404, "not found")
    row = db.upsert_user(900000001, "Гость", "demo")
    return {
        "token": auth.issue_token(row["tg_id"]),
        "user": {"id": row["id"], "first_name": "Гость", "username": "demo"},
    }


# ---------------------------------------------------------------- данные

MASTERS = [
    {"key": "nika", "name": "Ника", "role": "Старший мастер · основатель студии"},
    {"key": "natasha", "name": "Наташа", "role": "Младший мастер"}
]


@app.get("/api/catalog")
def catalog():
    return {
        "masters": MASTERS,
        "services": app.state.services,
        "piercings": [{"key": p["key"], "name": p["name"], "group": p["group"],
                       "heal_days": p["heal_days"]} for p in healing.PIERCINGS],
    }


@app.get("/api/me")
def me(user=Depends(current_user)):
    return UserOut(**{k: user[k] for k in ("id", "first_name", "username")})


# ---------------------------------------------------------------- трекеры

class TrackerIn(BaseModel):
    piercing: str
    started_at: int | None = None


class CheckIn(BaseModel):
    reminder: str
    done: bool = True


def _serialize(t: dict) -> dict:
    p = healing.BY_KEY.get(t["piercing"], {})
    reminders = healing.build_reminders(t["piercing"], t["started_at"])
    for r in reminders:
        r["done"] = (t["id"], r["key"]) in t.get("checks", {})
    return {
        "id": t["id"],
        "piercing": t["piercing"],
        "piercing_name": p.get("name", t["piercing"]),
        "started_at": t["started_at"],
        "reminders": reminders,
    }


@app.get("/api/trackers")
def list_trackers(user=Depends(current_user)):
    return [_serialize(t) for t in db.list_trackers(user["id"])]


@app.post("/api/trackers")
def create_tracker(body: TrackerIn, user=Depends(current_user)):
    if body.piercing not in healing.BY_KEY:
        raise HTTPException(400, "unknown piercing")
    now = int(time.time())
    started = body.started_at or now
    if started > now + 3600 * 12:
        raise HTTPException(400, "дата не может быть в будущем")
    if started < now - 5 * 365 * healing.DAY:
        raise HTTPException(400, "проверь дату — слишком давно")
    tid = db.add_tracker(user["id"], body.piercing, started)
    return {"id": tid}


@app.delete("/api/trackers/{tracker_id}")
def remove_tracker(tracker_id: int, user=Depends(current_user)):
    if not db.delete_tracker(user["id"], tracker_id):
        raise HTTPException(404, "not found")
    return {"ok": True}


@app.post("/api/trackers/{tracker_id}/check")
def mark_check(tracker_id: int, body: CheckIn, user=Depends(current_user)):
    if not db.toggle_check(user["id"], tracker_id, body.reminder, body.done):
        raise HTTPException(404, "not found")
    return {"ok": True}


@app.get("/health")
def health():
    return {"ok": True}


# ---------------------------------------------------------------- статика

app.mount("/static", StaticFiles(directory=os.path.join(BASE, "static")), name="static")


@app.get("/")
def index():
    return FileResponse(os.path.join(BASE, "static", "index.html"))
