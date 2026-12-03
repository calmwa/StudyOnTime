# Contributing

StudyOnTime is an independent student project. Start with the [README](README.md), [reviewer guide](docs/REVIEWER_GUIDE.md), and [codebase map](docs/engineering/CODEBASE-MAP.md) before proposing a change.

## Local development

Use Node.js 22.23.2 from [`.nvmrc`](.nvmrc), install the locked dependencies with `npm ci`, and use `npm run dev:local` for isolated fictional data. See the README for the safe verification commands. Database modes use separate disposable MySQL instances; never point test commands at a personal or hosted account database.

For code changes, extend the existing academic records, ownership checks, source/version validation, and application test coverage. Document migration, privacy, and security implications. Keep environment files, credentials, real course/student material, databases, and local diagnostic artifacts out of Git.

Describe the behavior changed, checks actually run, and unresolved limitations in a pull request. Controlled fixtures, live provider evaluation, hosted behavior, and educational outcomes are separate kinds of evidence.
