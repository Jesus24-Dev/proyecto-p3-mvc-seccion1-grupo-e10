## Checks

Run before you say a change is done:
- Backend: `cd backend && npm test && npx tsc --noEmit -p .`
- Frontend: `cd frontend && npm run lint && npm run build`. Typecheck through `npm run build` (`tsc -b`); plain `tsc --noEmit` checks zero files here.
- UI smoke (needs the stack running): `cd frontend && npm run test:e2e`. See `frontend/e2e/README.md`.

Code review rules live in `CODING_STANDARDS.md`.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on this repo, through the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The 5 default labels: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
