"""
Протоколы заживления.

ВАЖНО: сроки ниже — общепринятые в индустрии ориентиры, а НЕ утверждённый
протокол Bright. Перед публикацией их должны подтвердить Ника и Наташа.
В приложении такие пункты помечаются флагом `unconfirmed`, чтобы это было
видно и клиенту, и мастерам.

Группы:
  A — проколы, где нужен даунсайз (длинная штанга на первичный отёк)
  B — без даунсайза, но нужны контрольные осмотры
  C — особый уход (соски, поверхностные проколы)
"""

DAY = 86400

# смещения в днях от даты прокола
PROTOCOLS = {
    "A": [
        {"key": "downsize", "title": "Даунсайз", "day": 60,
         "hint": "Заменить украшение на короче: длинная штанга цепляется "
                 "и мешает заживлению."},
        {"key": "checkup", "title": "Осмотр у мастера", "day": 105,
         "hint": "Проверить угол, кожу и посадку украшения."},
        {"key": "cleaning", "title": "Профессиональная чистка", "day": 195,
         "hint": "Снять налёт, который не убирается домашним уходом."},
    ],
    "B": [
        {"key": "checkup_1", "title": "Первый осмотр", "day": 42,
         "hint": "Убедиться, что заживление идёт по плану."},
        {"key": "checkup_2", "title": "Плановый осмотр", "day": 105,
         "hint": "Контроль через три месяца."},
        {"key": "cleaning", "title": "Профессиональная чистка", "day": 195,
         "hint": "Профилактика налёта и раздражения."},
    ],
    "C": [
        {"key": "self_check", "title": "Проверить посадку", "day": 45,
         "hint": "Оценить, не жмёт ли украшение после спада отёка."},
        {"key": "checkup", "title": "Осмотр у мастера", "day": 105,
         "hint": "Поверхностные проколы требуют контроля приживления."},
        {"key": "cleaning", "title": "Профессиональная чистка", "day": 195,
         "hint": "Аккуратно снять налёт вокруг основания."},
    ],
}

# типы проколов, которые ставит студия
PIERCINGS = [
    {"key": "lobe",        "name": "Мочка",              "group": "A", "service": "Мочка",                       "heal_days": 56},
    {"key": "lobe_h",      "name": "Горизонтальная мочка", "group": "A", "service": "Горизонтальная мочка",      "heal_days": 70},
    {"key": "helix",       "name": "Хеликс",             "group": "A", "service": "Хрящ (любой прокол)",         "heal_days": 240},
    {"key": "tragus",      "name": "Трагус",             "group": "A", "service": "Хрящ (любой прокол)",         "heal_days": 240},
    {"key": "conch",       "name": "Конч",               "group": "A", "service": "Хрящ (любой прокол)",         "heal_days": 240},
    {"key": "rook",        "name": "Рук",                "group": "A", "service": "Хрящ (любой прокол)",         "heal_days": 240},
    {"key": "daith",       "name": "Дейс",               "group": "A", "service": "Хрящ (любой прокол)",         "heal_days": 270},
    {"key": "industrial",  "name": "Индастриал",         "group": "A", "service": "Хрящ (любой прокол)",         "heal_days": 300},
    {"key": "septum",      "name": "Септум",             "group": "B", "service": "Любой прокол лица",           "heal_days": 56},
    {"key": "nostril",     "name": "Ноздря",             "group": "B", "service": "Любой прокол лица",           "heal_days": 105},
    {"key": "bridge",      "name": "Бридж",              "group": "B", "service": "Любой прокол лица",           "heal_days": 84},
    {"key": "eyebrow",     "name": "Бровь",              "group": "B", "service": "Любой прокол лица",           "heal_days": 70},
    {"key": "lip",         "name": "Губа / лабрет",      "group": "B", "service": "ВПК/ПК/Кристина/губы",        "heal_days": 56},
    {"key": "medusa",      "name": "Медуза",             "group": "B", "service": "ВПК/ПК/Кристина/губы",        "heal_days": 70},
    {"key": "tongue",      "name": "Язык",               "group": "B", "service": "Язык",                       "heal_days": 42},
    {"key": "navel",       "name": "Пупок",              "group": "A", "service": "Пупок",                      "heal_days": 270},
    {"key": "nipple",      "name": "Сосок",              "group": "C", "service": "Сосок",                      "heal_days": 240},
    {"key": "microdermal", "name": "Микродермал",        "group": "C", "service": "Микродермал",                "heal_days": 300},
    {"key": "intimate",    "name": "Интим",              "group": "B", "service": "ВПК/ПК/Кристина/губы",        "heal_days": 70},
]

BY_KEY = {p["key"]: p for p in PIERCINGS}


def build_reminders(piercing_key: str, started_at: int) -> list[dict]:
    """Расписание напоминаний для конкретного прокола."""
    p = BY_KEY.get(piercing_key)
    if not p:
        return []
    out = []
    for step in PROTOCOLS[p["group"]]:
        out.append({
            "key": step["key"],
            "title": step["title"],
            "hint": step["hint"],
            "due_at": started_at + step["day"] * DAY,
            "day": step["day"],
            "unconfirmed": True,
        })
    out.append({
        "key": "healed",
        "title": "Ориентир: заживление",
        "hint": "Если всё спокойно — можно обсудить смену украшения.",
        "due_at": started_at + p["heal_days"] * DAY,
        "day": p["heal_days"],
        "unconfirmed": True,
    })
    return sorted(out, key=lambda x: x["due_at"])
