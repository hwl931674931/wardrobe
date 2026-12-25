# ADR-006: Frontend Pure-Logic Modularization & Page Slimming

- **Status**: Accepted
- **Date**: 2026-12-25

## Context

The four primary Mini Program pages (`pages/home`, `pages/wardrobe`, `pages/travel`, `pages/inspiration`) originally accumulated large inline helper blocks (category classification tables, CPW arithmetic, time-of-day greetings, administrative region parsing, masonry column splitting, and storage usage accounting). Coupling pure business rules directly inside `Page({...})` files made them difficult to unit test in Node.js without mocking the entire WeChat Mini Program runtime.

## Decision

1. **Extract zero-`wx` pure-logic modules** under `miniprogram/utils/` with deterministic inputs and outputs:
   - `utils/wardrobe-classifier.js`: category keyword tables & `classifyGarmentCategory`
   - `utils/cpw.js`: cost-per-wear & wardrobe diagnostics
   - `utils/greeting.js`: time-of-day greeting metadata (`getGreetingMeta(hourOverride)`)
   - `utils/weather-advice.js`: thermal sensitivity & layering fallback advice
   - `utils/region-helper.js`: Chinese administrative region parsing & date label formatting
   - `utils/travel-packer.js`: trip day calculation & packing checklist merging
   - `utils/feed-layout.js`: masonry column splitting, favorite merging, and post normalization
   - `utils/storage-quota.js`: Mini Program-safe UTF-8 byte estimator (guarded when Node `Buffer` is absent) wired into `utils/store.js`
2. **Wire extracted helpers directly back into page controllers** so pages remain thin view/event orchestrators and share a single source of truth with offline tests.
3. **Require offline Node regression tests** under `tools/localdebug/test-*.js` for every extracted module, executed automatically by `npm test` and GitHub Actions CI.

## Consequences

- Pages shrink meaningfully with zero behavioral regressions.
- Core domain calculations run in milliseconds during CI without needing WeChat DevTools or network access.
- Future refactors of `utils/cloud.js` will follow the same domain-adapter extraction pattern.
