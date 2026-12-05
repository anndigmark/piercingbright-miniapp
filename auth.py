"""
Проверка подписи Telegram initData и выдача собственного токена сессии.

Алгоритм из официальной доки:
  1. разобрать initData как query string
  2. убрать hash
  3. отсортировать пары по ключу, склеить через \n
  4. secret = HMAC_SHA256(key="WebAppData", msg=BOT_TOKEN)
  5. expected = HMAC_SHA256(key=secret, msg=data_check_string)
  6. сравнить constant-time
  7. проверить свежесть auth_date
"""
import hashlib
import hmac
import json
import os
import time
from urllib.parse import parse_qsl

BOT_TOKEN = os.getenv("BOT_TOKEN", "")
SESSION_SECRET = os.getenv("SESSION_SECRET", "dev-secret-change-me")
SESSION_TTL = 60 * 60 * 24 * 7  # неделя
MAX_AGE = 60 * 60 * 24         # initData старше суток не принимаем


def validate_init_data(init_data: str, max_age: int = MAX_AGE) -> dict | None:
    """Возвращает распарсенные данные или None, если подпись/срок не сошлись."""
    if not init_data or not BOT_TOKEN:
        return None

    try:
        pairs = dict(parse_qsl(init_data, strict_parsing=True))
    except ValueError:
        return None

    received_hash = pairs.pop("hash", None)
    if not received_hash:
        return None

    data_check_string = "\n".join(f"{k}={v}" for k, v in sorted(pairs.items()))
    secret_key = hmac.new(b"WebAppData", BOT_TOKEN.encode(), hashlib.sha256).digest()
    expected = hmac.new(secret_key, data_check_string.encode(), hashlib.sha256).hexdigest()

    if not hmac.compare_digest(expected, received_hash):
        return None

    try:
        auth_date = int(pairs.get("auth_date", "0"))
    except ValueError:
        return None
    if max_age and time.time() - auth_date > max_age:
        return None

    if "user" in pairs:
        try:
            pairs["user"] = json.loads(pairs["user"])
        except json.JSONDecodeError:
            return None
    return pairs


# ---------------------------------------------------------------- сессия

def issue_token(tg_id: int) -> str:
    exp = int(time.time()) + SESSION_TTL
    payload = f"{tg_id}.{exp}"
    sig = hmac.new(SESSION_SECRET.encode(), payload.encode(), hashlib.sha256).hexdigest()[:32]
    return f"{payload}.{sig}"


def read_token(token: str) -> int | None:
    try:
        tg_id_s, exp_s, sig = token.split(".")
        payload = f"{tg_id_s}.{exp_s}"
        expected = hmac.new(
            SESSION_SECRET.encode(), payload.encode(), hashlib.sha256
        ).hexdigest()[:32]
        if not hmac.compare_digest(expected, sig):
            return None
        if int(exp_s) < time.time():
            return None
        return int(tg_id_s)
    except (ValueError, AttributeError):
        return None
