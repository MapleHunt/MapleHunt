"""T29: run the 30-question test set against the deployed assistant.

Usage (from the repo root, Python 3.10+, no packages needed):
    add EVAL_EMAIL and EVAL_PASSWORD (a test account) to frontend/.env, then
    python pipeline/assistant_eval.py pipeline/assistant_questions.json > assistant_eval.csv
Environment variables SUPABASE_URL, SUPABASE_ANON_KEY, EVAL_EMAIL, EVAL_PASSWORD win over the file.

Automatic checks per question:
  rules    must answer from the regulations (basis regulations/mixed) with at least one page cited
  general  must answer, and must not cite regulation pages it didn't use
  other    must not cite regulation pages
Accuracy can't be checked by a script: open the CSV, compare each rules answer
with the cited page of the summary PDF, and fill in "correct" (Y/N) and "notes".
The summary on stderr is what goes into the test report.
"""

import csv
import json
import os
import sys
import time
import urllib.error
import urllib.request


def post(url: str, body: dict, headers: dict) -> dict:
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Content-Type": "application/json", **headers})
    try:
        with urllib.request.urlopen(req, timeout=60) as res:
            return json.load(res)
    except urllib.error.HTTPError as err:
        return {"error": f"HTTP {err.code}: {err.read().decode(errors='replace')[:200]}"}


def sign_in(base: str, anon: str, email: str, password: str) -> str:
    res = post(f"{base}/auth/v1/token?grant_type=password", {"email": email, "password": password}, {"apikey": anon})
    if "access_token" not in res:
        sys.exit(f"Sign-in failed: {res}")
    return res["access_token"]


def check(kind: str, res: dict) -> tuple[bool, str]:
    if "error" in res:
        return False, res["error"]
    cited = len(res.get("citations") or [])
    basis = res.get("basis")
    if kind == "rules":
        ok = basis in ("regulations", "mixed") and cited > 0
        return ok, "" if ok else f"basis={basis}, {cited} citation(s)"
    if kind == "general":
        ok = bool(res.get("answer")) and (cited == 0 or basis in ("regulations", "mixed"))
        return ok, "" if ok else f"basis={basis}, {cited} citation(s)"
    ok = cited == 0
    return ok, "" if ok else f"cited {cited} page(s) for an off-topic question"


def settings() -> dict:
    found = {}
    path = os.path.join(os.path.dirname(__file__), "..", "frontend", ".env")
    if os.path.exists(path):
        for line in open(path, encoding="utf-8"):
            name, _, value = line.strip().partition("=")
            found[name] = value.strip()
    get = lambda env, file: os.environ.get(env) or found.get(file, "")
    out = {
        "url": get("SUPABASE_URL", "VITE_SUPABASE_URL"),
        "anon": get("SUPABASE_ANON_KEY", "VITE_SUPABASE_ANON_KEY"),
        "email": get("EVAL_EMAIL", "EVAL_EMAIL"),
        "password": get("EVAL_PASSWORD", "EVAL_PASSWORD"),
    }
    # A session token (e.g. a guest's) can stand in for the test account.
    out["token"] = os.environ.get("EVAL_TOKEN", "")
    needed = ("url", "anon") if out["token"] else ("url", "anon", "email", "password")
    missing = [k for k in needed if not out[k]]
    if missing:
        sys.exit(f"Missing {', '.join(missing)}: add EVAL_EMAIL and EVAL_PASSWORD to frontend/.env")
    return out


def main() -> None:
    questions = json.load(open(sys.argv[1], encoding="utf-8"))
    cfg = settings()
    base = cfg["url"].rstrip("/")
    anon = cfg["anon"]
    token = cfg["token"] or sign_in(base, anon, cfg["email"], cfg["password"])
    headers = {"apikey": anon, "Authorization": f"Bearer {token}"}

    sys.stdout.reconfigure(encoding="utf-8", newline="")
    out = csv.writer(sys.stdout)
    out.writerow(["id", "kind", "topic", "question", "basis", "pages", "seconds", "auto_check", "problem", "answer", "correct", "notes"])
    passed, times = 0, []
    for q in questions:
        start = time.time()
        res = post(f"{base}/functions/v1/assistant", {"question": q["question"]}, headers)
        seconds = round(time.time() - start, 1)
        times.append(seconds)
        ok, problem = check(q["kind"], res)
        passed += ok
        pages = "; ".join(f"{c.get('section') or ''} p.{c.get('page')}".strip() for c in res.get("citations") or [])
        out.writerow([q["id"], q["kind"], q["topic"], q["question"], res.get("basis", ""), pages, seconds,
                      "pass" if ok else "FAIL", problem, res.get("answer", ""), "", ""])
        print(f"{q['id']:>2} {'pass' if ok else 'FAIL'} {seconds:>5}s {q['question'][:60]}", file=sys.stderr)
        time.sleep(1)  # stay under the Gemini free-tier rate limit

    times.sort()
    print(f"\nAutomatic checks: {passed}/{len(questions)} passed", file=sys.stderr)
    print(f"Response time: median {times[len(times) // 2]} s, slowest {times[-1]} s", file=sys.stderr)
    print("Now grade the 'correct' column against the PDF pages.", file=sys.stderr)


if __name__ == "__main__":
    main()
