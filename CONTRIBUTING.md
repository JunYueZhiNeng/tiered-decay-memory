# Contributing

Thanks for helping make memory governance a boring, reliable standard.

## Ground rules

- **Zero runtime dependencies.** Only Node.js built-ins (Node >= 18).
- **Deterministic rules.** The engine must stay model-free and network-free.
  Intelligence belongs in `PinPolicy` / `CompactionPolicy` ports, not in the core.
- **Fail closed.** Never silently drop user content; report imbalances honestly.
- **Only add, never weaken.** New capabilities come as new ports/options with
  safe defaults; existing behavior and tests must keep passing.

## Workflow

1. Fork and create a branch from `main`.
2. Make your change with tests (`node --test`, files in `test/`).
3. Run the full suite and the example:
   ```bash
   npm test
   node examples/quickstart.js
   ```
4. If you touch performance-sensitive paths, run `node bench/run.js` and
   include before/after numbers in your PR.
5. Open a pull request describing the behavior change and the audit impact.

By contributing you agree your contributions are licensed under Apache-2.0.
Trademark and brand names are not part of this grant (see TRADEMARKS.md).
