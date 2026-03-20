---
phase: 1
slug: foundation
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-03-20
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (installed as dev dependency in project root) |
| **Config file** | vitest.config.ts — created in Wave 0 of Phase 1 |
| **Quick run command** | `npx vitest run --reporter=verbose` |
| **Full suite command** | `npx vitest run` |
| **Estimated runtime** | ~5 seconds |

---

## Sampling Rate

- **After every task commit:** Run `npx tsx server/smoke-test.ts`
- **After every plan wave:** Run `npx vitest run`
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** 10 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 1-01-01 | 01 | 1 | PLAT-01 | smoke | `npx tsx server/smoke-test.ts` | ❌ W0 | ⬜ pending |
| 1-01-02 | 01 | 1 | PLAT-01 | manual | Open browser at http://localhost:3000 | - | ⬜ pending |
| 1-01-03 | 01 | 1 | PLAT-02 | smoke/manual | `docker compose up -d && curl http://localhost/health` | - | ⬜ pending |
| 1-01-04 | 01 | 1 | PLAT-02 | static | `grep -c 'client_max_body_size 50M' nginx/nginx.conf` | ❌ W0 | ⬜ pending |
| 1-01-05 | 01 | 1 | SC-3 | smoke | `npx tsx server/smoke-test.ts` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `server/smoke-test.ts` — covers PLAT-01, SC-3 (library imports + server health)
- [ ] `vitest.config.ts` — Vitest configuration pointing to `server/` and `client/src/`
- [ ] `nginx/nginx.conf` — Nginx config file with client_max_body_size 50M
- [ ] Framework install: `npm install -D vitest` — if not yet in devDependencies

*If none: "Existing infrastructure covers all phase requirements."*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Upload form renders in browser | PLAT-01 | Visual UI verification | Open http://localhost:3000, confirm upload form visible |
| Docker container reachable | PLAT-02 | Requires Docker runtime | Run `docker compose up -d`, then `curl http://localhost/health` |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 10s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
