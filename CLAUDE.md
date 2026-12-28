# Rules for this repository

- Public repository: no keys, tokens, sync links (`#sync=`) or personal data, also not in the history.
- Commit and push every finished change. GitHub Pages publishes `main`.
- With every release raise `APP_VERSION` (js/base.js) and `VERSION` (sw.js) together.
- The data of the three older apps is only read, never written.
- Run `sh test/all.sh` before pushing. Keep the credits in README and Settings › About.
