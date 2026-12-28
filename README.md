# Streak Beat

A phone-friendly web app for keeping a daily fitness streak. Thirty minutes counts, whatever the activity.

- `PRD.md`: what it does and why
- `CLAUDE.md`: how it is built, and the decisions so far
- `screens/`: the designs

Sign-in uses Bluesky. Workouts are saved publicly in each person's own Bluesky account. Heart rate and effort stay on the device unless shared for that workout. There is no server or database.

## Running it

```bash
npm install
npm test
npm run dev
```

Open http://127.0.0.1:5173/ (not `localhost`; Bluesky's local sign-in requires this address).

Add `?demo` for a pretend account, or `?demo=new`, `?demo=risk` or `?demo=reset` for other situations. `&date=2026-12-27` pretends it is that day. These work only in development.

## Going live

In **Settings → Pages**, set **Source** to **GitHub Actions**. Every push to `main` then runs the tests and publishes the site.
