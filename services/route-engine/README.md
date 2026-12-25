# route-engine

Python + FastAPI AI route optimizer (OR-Tools VRPTW). Not a pnpm workspace member.

```bash
python -m venv .venv && source .venv/Scripts/activate   # Windows Git Bash; use .venv/bin/activate on macOS/Linux
pip install -r requirements-dev.txt
uvicorn main:app --reload      # http://localhost:8000/health, docs at /docs
pytest                        # add --cov for coverage
ruff check . && mypy .
```

Layout: `main.py` (app), `app/schemas.py` (Pydantic models), `app/solver.py` (OR-Tools VRPTW), `app/fallback.py` (greedy + last-known-good fallback chain), `app/routers/` (`/health`, `POST /optimize`, `POST /constraints/parse`), `app/llm/` (OpenAI client + prompt templates), `app/config.py` (env settings).
