"""SQLite: пользователи и трекеры. Для прототипа достаточно, схема готова к Postgres."""
import os
import sqlite3
import time

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
# по умолчанию кладём базу рядом с проектом, в папку data/ — работает и на Windows, и на Linux
DB_PATH = os.getenv("DB_PATH") or os.path.normpath(
    os.path.join(BASE_DIR, "..", "data", "bright.db")
)

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    tg_id       INTEGER UNIQUE NOT NULL,
    first_name  TEXT,
    username    TEXT,
    created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS trackers (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    piercing    TEXT NOT NULL,
    started_at  INTEGER NOT NULL,
    created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS checks (
    tracker_id  INTEGER NOT NULL REFERENCES trackers(id) ON DELETE CASCADE,
    reminder    TEXT NOT NULL,
    done_at     INTEGER NOT NULL,
    PRIMARY KEY (tracker_id, reminder)
);

CREATE INDEX IF NOT EXISTS idx_trackers_user ON trackers(user_id);
"""


def connect() -> sqlite3.Connection:
    parent = os.path.dirname(os.path.abspath(DB_PATH))
    if parent:
        os.makedirs(parent, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init() -> None:
    with connect() as conn:
        conn.executescript(SCHEMA)


def upsert_user(tg_id: int, first_name: str = "", username: str = "") -> sqlite3.Row:
    now = int(time.time())
    with connect() as conn:
        conn.execute(
            "INSERT INTO users (tg_id, first_name, username, created_at) VALUES (?, ?, ?, ?) "
            "ON CONFLICT(tg_id) DO UPDATE SET first_name=excluded.first_name, "
            "username=excluded.username",
            (tg_id, first_name, username, now),
        )
        return conn.execute("SELECT * FROM users WHERE tg_id = ?", (tg_id,)).fetchone()


def list_trackers(user_id: int) -> list[dict]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT * FROM trackers WHERE user_id = ? ORDER BY started_at DESC",
            (user_id,),
        ).fetchall()
        checks = {
            (r["tracker_id"], r["reminder"]): r["done_at"]
            for r in conn.execute(
                "SELECT c.* FROM checks c JOIN trackers t ON t.id = c.tracker_id "
                "WHERE t.user_id = ?",
                (user_id,),
            ).fetchall()
        }
    return [dict(r, checks=checks) for r in rows]


def add_tracker(user_id: int, piercing: str, started_at: int) -> int:
    now = int(time.time())
    with connect() as conn:
        cur = conn.execute(
            "INSERT INTO trackers (user_id, piercing, started_at, created_at) "
            "VALUES (?, ?, ?, ?)",
            (user_id, piercing, started_at, now),
        )
        return cur.lastrowid


def delete_tracker(user_id: int, tracker_id: int) -> bool:
    with connect() as conn:
        cur = conn.execute(
            "DELETE FROM trackers WHERE id = ? AND user_id = ?", (tracker_id, user_id)
        )
        return cur.rowcount > 0


def toggle_check(user_id: int, tracker_id: int, reminder: str, done: bool) -> bool:
    with connect() as conn:
        owns = conn.execute(
            "SELECT 1 FROM trackers WHERE id = ? AND user_id = ?", (tracker_id, user_id)
        ).fetchone()
        if not owns:
            return False
        if done:
            conn.execute(
                "INSERT OR REPLACE INTO checks (tracker_id, reminder, done_at) VALUES (?, ?, ?)",
                (tracker_id, reminder, int(time.time())),
            )
        else:
            conn.execute(
                "DELETE FROM checks WHERE tracker_id = ? AND reminder = ?",
                (tracker_id, reminder),
            )
        return True
