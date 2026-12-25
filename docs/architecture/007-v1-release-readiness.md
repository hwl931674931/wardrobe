# ADR-007: v1.0.0 Release Readiness & Stability Guarantees

- **Status**: Accepted
- **Date**: 2026-12-25

## Context

Across `v0.1.0` through `v0.4.0`, the project matured from an initial source-available release into a dual-mode, multi-theme, fully tested AGPL-3.0 + Commercial open-source project. Before tagging `v1.0.0`, we formalize the stability guarantees that downstream deployers and contributors can rely on.

## Decision

Starting with `v1.0.0`, this repository enforces five release invariants in CI (`npm run verify:all`):

1. **Zero Hardcoded Secrets or Real Upstream Hosts**: `npm run check:public` blocks real AppIDs, CloudBase environment IDs, API keys, and concrete third-party API hosts across all tracked files.
2. **Dual Transparent-Cutout Modes on `main`**:
   - Mode A (`fastapi`) maintains contract compatibility with `wardrobe-api` `v1.x`.
   - Mode B (`aliyun-dashscope`) executes every asynchronous step strictly inside WeChat CloudBase's `60s` timeout budget.
3. **WCAG AA Accessibility Across All Built-In Skins**: `npm run theme:check` enforces 20 required CSS tokens and `>= 4.5:1` contrast ratios on primary text and accent buttons across all 10 skins.
4. **Complete Offline Test Coverage**: 74 offline test suites cover all 11 CloudFunctions (via VM sandboxes with `wx-server-sdk` mocks) and all pure-logic frontend utilities without network access.
5. **Semantic Versioning & Compatibility Table**: Any breaking change to CloudBase collection schemas or `wardrobe-api` relay payloads requires a major version bump and explicit notes in `CHANGELOG.md`.
