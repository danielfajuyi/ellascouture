Visual / interaction QA harness (a development tool, NOT part of the app; nothing here is a project dependency).
It serves the built client and answers every /api call with canned data, so screens and flows can be checked
without Supabase. Needs Python with Playwright + Chromium installed (pip install playwright; playwright install chromium).

  cd client && npm run build && npx vite preview --port 4173 --host 127.0.0.1 &
  cd scripts/qa && mkdir -p shots && python3 qa.py        # screenshots into shots/
  python3 flow.py   # quote wizard + signing;  flow2.py: repeat/moodboard;  flow3.py: self-measurement

qa.py holds the mock data and handler: extend it when you add endpoints. An unmocked /admin GET returns [].

Phase 7 additions: pwa.py (service worker, manifest, icons, offline page, /api never cached) and push_ui.py (notification toggle with a
stubbed push manager: the real push services cannot be reached from a test browser). qa.py's mock admin must include the permissions
'backup' and 'analytics' to see those pages.
