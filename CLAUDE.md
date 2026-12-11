# CLAUDE.md

Project: **Gas Station Gains (GSG)**, "GAINS ON THE MOVE".

Follow `AGENTS.md`. It holds the permanent rules, workflow and codebase map for every agent, Claude included.

Session start checklist:
1. Read `GSG-DEVELOPMENT-STATUS.md` for the current cycle and next assignment.
2. Check `GSG-DECISIONS-AND-TESTS.md` (and the archived decision log it points to) before asking the owner anything; many questions are already answered.
3. Keep the four active documents (`GSG-MASTER-VISION.md`, `GSG-ACTIVE-SPECIFICATION.md`, `GSG-DEVELOPMENT-STATUS.md`, `GSG-DECISIONS-AND-TESTS.md`) current with every change. The detailed register and specifications are archived in `archive/docs-2026-12-09/`.
4. Before ending a session, commit and push to the assigned development branch, and verify the remote commit. Nothing may exist only in a temporary environment.

Claude-specific notes:
- Do not include model identifiers in commits or documents.
- The cloud session can push only to its assigned branch. Tags and other refs need the owner (see `archive/README.md`).
- The session network may block the production site and data providers. Mark anything unverified as **unverified**.
