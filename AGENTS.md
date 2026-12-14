# Kanban Studio: a project management web app

## Business Requirements

A project management app that anyone can understand. Key features:
- People create an account and sign in; an administrator manages the accounts
- A user has as many Kanban boards as they want, created empty or from a template
- A board can be shared with other users, who can either edit it or only view it
- Columns can be added, renamed, reordered, limited (maximum number of cards), marked as "done" and deleted
- Cards are moved with drag and drop and carry a title, details, a priority, a due date, labels, a person in charge and a checklist
- Cards can be searched and filtered; the last changes can be undone; every change is logged in the board's activity
- There is an AI chat in a sidebar; the AI can create, edit and move cards and columns

The first version (the MVP: one hardcoded user, one board) is described in docs/PLAN.md, parts 1 to 10. Version 2 and what is planned next are at the end of that document.

## Limitations

- A fresh install has one account, `user` / `password`, which is an administrator. Anyone who reaches the app can create a member account.
- This runs locally (in a Docker container). There is no email, so a forgotten password is reset by an administrator.
- Two people editing the same board at the same moment: the second save is refused and that person's board is reloaded.

## Technical Decisions

- NextJS frontend, built as a static export
- Python FastAPI backend, including serving the static NextJS site at /
- Everything packaged into a Docker container
- Use "uv" as the package manager for python in the Docker container
- Use OpenRouter for the AI calls. An OPENROUTER_API_KEY is in .env in the project root
- Use `nvidia/nemotron-3.5-super-vl:free` as the model (a free model: the OpenRouter account has no credits). The original choice was `openai/gpt-oss-120b`, which needs purchased credits; to go back, change `MODEL` in backend/app/ai.py
- Use SQLLite local database for the database, creating a new db if it doesn't exist
- Start and Stop server scripts for Mac, PC, Linux in scripts/

## Color Scheme

- Accent Yellow: `#ecad0a` - accent lines, highlights
- Blue Primary: `#209dd7` - links, key sections
- Purple Secondary: `#753991` - submit buttons, important actions
- Dark Navy: `#032147` - main headings
- Gray Text: `#888888` - supporting text, labels

Status colors (danger, warning, success) are defined next to these in frontend/src/app/globals.css.

## Coding standards

1. Use latest versions of libraries and idiomatic approaches as of today
2. Keep it simple - NEVER over-engineer, ALWAYS simplify, NO unnecessary defensive programming. No features beyond the ones asked for - focus on simplicity.
3. Be concise. Keep README minimal. IMPORTANT: no emojis ever
4. When hitting issues, always identify root cause before trying a fix. Do not guess. Prove with evidence, then fix the root cause.
5. Write the interface for people who have never used a Kanban tool: plain words, a sentence of explanation where a screen is not obvious, a confirmation before anything that cannot be undone.

## Working documentation

All documents for planning and executing this project will be in the docs/ directory.
Please review the docs/PLAN.md document before proceeding.
