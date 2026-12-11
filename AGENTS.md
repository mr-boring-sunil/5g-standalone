# Repository instructions

1. Use Node.js + Express, React, and PostgreSQL. Write application code in JavaScript only. No AI/ML features.
2. Work only on the step the user requests. Do not start later modules.
3. Never fake an integration. Report missing tools as `unavailable`. Use mocks only in unit tests.
4. Run the API as a non-root user. Route privileged actions through a restricted helper.
5. Execute commands with argument arrays. Never build shell command strings from input.
6. Validate every input, check the user's role, and audit every change.
7. Check official documentation for the installed tool version. Do not guess APIs. Record versions in `docs/versions.md`.
8. A step is done when tests pass, the real integration check is described, and documentation is updated.
9. At the end of each step, report what works, what is untested, and what is missing.
