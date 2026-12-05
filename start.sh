#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

if [ ! -d ".venv" ]; then
  echo "Первый запуск: создаю окружение..."
  python3 -m venv .venv
fi

echo "Проверяю зависимости..."
./.venv/bin/python -m pip install -q -r requirements.txt

if [ -f ".env" ]; then
  set -a
  . ./.env
  set +a
fi

echo
echo "============================================"
echo "  Открой в браузере:  http://localhost:${PORT:-8000}"
echo "  Остановить:         Ctrl+C"
echo "============================================"
echo

cd app
exec ../.venv/bin/python -m uvicorn main:app --host 0.0.0.0 --port "${PORT:-8000}"
