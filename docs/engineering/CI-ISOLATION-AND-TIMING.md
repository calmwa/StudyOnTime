# Isolated verification

The CI workflow runs code/SQLite checks, direct compilation, separate disposable MySQL modes, and browser checks. The local harness clears inherited service configuration and uses temporary copies/data; it does not load account environment files or run hosted build hooks for compilation-only checks.

## Local commands

Run `npm run engineering:checkpoint` for the full isolated local checkpoint. Use `npm run check:ci:build` for compilation only. The three MySQL modes must run separately because each owns its disposable database and restore/cleanup path:

```sh
npm run check:legacy:mysql
npm run check:canvas:mysql
npm run check:study:mysql
```

Do not point these checks at a personal or hosted database. Do not use `npm run build` as a compile-only check: it includes hosted configuration and database hooks.

## Evidence limits

The [README](../../README.md#testing-and-evaluation) records the historical November 29 baseline and states which results were not rerun for this submission. Local controlled responses are not live provider, school, hosted lifecycle, production load, or human educational evidence. An unavailable service or unsupported local environment must be reported separately from an application assertion failure.
