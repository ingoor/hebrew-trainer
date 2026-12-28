# Rules for this repository

- Public repository: no keys, tokens, sync links (`#sync=`) or personal data, also not in the history.
- Commit and push every finished change. GitHub Pages publishes `main`.
- With every release raise `APP_VERSION` (js/base.js) and `VERSION` (sw.js) together, and add an entry at the top of `CHANGES` (js/changes.js).
- The data of the three older apps is only read, never written.
- Run `sh test/all.sh` before pushing. Keep the credits in README and Settings › About.
- Sync is optional: without a connection the app sends nothing and shows no messages about it.
- `google-sheet/Code.gs` is changed here first, then pasted into the Apps Script project by hand and deployed as a new version. Say so when it was changed.
