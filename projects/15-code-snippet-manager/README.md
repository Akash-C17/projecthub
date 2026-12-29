# #15 — Code Snippet Manager

- **Difficulty:** Beginner
- **Description:** Developer code snippet manager with syntax highlighting, folders, and tag organization.
- **Reference Repo:** [antonreshetov/massCode](https://github.com/antonreshetov/massCode)
- **Hub Page:** [https://akash-c17.github.io/projecthub/projects/15](https://akash-c17.github.io/projecthub/projects/15)

---

## Features

- Create, edit, and delete snippets with a title, language tag, and code body.
- Search snippets by title and filter by language tag (combined live filtering).
- One-click **Copy** button with inline visual confirmation (`Copied!` / `Copy failed`) and screen-reader status announcement.
- Exact indentation, tabs, and line break preservation (`white-space: pre`).
- Safe DOM rendering: all snippet content is inserted with `textContent` (never `innerHTML`).
- Persistence in browser `localStorage` under `projecthub.code-snippet-manager.v1`:
  - **Corrupted or invalid data:** Shows a warning banner, does not overwrite the stored key, keeps edits in memory for the session, and overwrites only after you confirm **Reset storage**.
  - **Quota exceeded or unavailable storage:** Keeps your form contents intact and shows an error explaining the change was not saved.
- Validation for empty or whitespace-only fields, confirmation modal (`<dialog>`) before deleting or resetting storage, and empty states for both no saved snippets and no search/filter matches.
- Responsive layout, automatic light and dark color schemes (`color-scheme: light dark`), visible focus indicators, and keyboard accessibility.

---

## How to Run

No dependencies or build step are required.

- **Option 1 (Direct file):** Open `projects/15-code-snippet-manager/index.html` in a browser.
- **Option 2 (Local static server — recommended for Clipboard API):**
  ```bash
  npx serve projects/15-code-snippet-manager
  ```
  or with Python:
  ```bash
  python -m http.server 8000 --directory projects/15-code-snippet-manager
  ```
  Then open `http://localhost:8000`.

---

## Files

- `index.html` — Semantic page structure, form, search/filter bar, and native confirmation `<dialog>`.
- `styles.css` — Responsive styles with automatic light/dark theme tokens.
- `app.js` — Vanilla JavaScript state, `localStorage` handling, DOM rendering, and clipboard copy.

---

## Starter Tasks (Pick One for Your PR)

- [x] Scaffold a clean starter app inside this folder (HTML/CSS/JS or React/Next.js) with responsive layout.
- [x] Implement the core interactive feature and add clear usage instructions to this README.
- [x] Add basic input validation, empty states, and accessible keyboard navigation.

---

## How to Contribute

1. Comment on an open issue (or [raise a new issue](https://github.com/Akash-C17/projecthub/issues/new/choose)) to claim this project.
2. Fork [`Akash-C17/projecthub`](https://github.com/Akash-C17/projecthub) and create a branch:
   ```bash
   git checkout -b feat/15-code-snippet-manager
   ```
3. Add your implementation inside `projects/15-code-snippet-manager/`.
4. Commit, push, and open a Pull Request!
