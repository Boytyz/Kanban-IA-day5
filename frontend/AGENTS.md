# Frontend

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4. Built as a static export (`npm run build` writes `out/`) and served by the FastAPI backend. There is no Next.js server at runtime.

## Layout

- `src/app/layout.tsx` - root layout, fonts (Space Grotesk for display, Manrope for body), metadata
- `src/app/page.tsx` - the single page; renders `App`
- `src/app/globals.css` - Tailwind import and the color scheme as CSS variables
- `src/components/App.tsx` - checks the session, then shows `AuthForm` or the page named by the URL
- `src/components/AuthForm.tsx` - sign in and create account
- `src/components/AppHeader.tsx` - the top bar: navigation, the user's name, log out
- `src/components/BoardsPage.tsx` - the home page: the user's boards; create, rename, duplicate, delete
- `src/components/KanbanBoard.tsx` - one board: state, drag and drop, saving, undo, filters, dialogs and the chat sidebar
- `src/components/KanbanColumn.tsx` - a droppable column with its title, menu and card limit
- `src/components/KanbanCard.tsx` - a sortable card; `CardFace` is what a card shows
- `src/components/KanbanCardPreview.tsx` - the card shown under the cursor while dragging
- `src/components/CardDialog.tsx` - everything about one card: details, column, priority, due date, person, labels, checklist
- `src/components/NewCardForm.tsx` - the add card form at the bottom of a column
- `src/components/FilterBar.tsx` - search and filters above the columns
- `src/components/ShareDialog.tsx` - who can see a board
- `src/components/ActivityDialog.tsx` - the board's history
- `src/components/ChatSidebar.tsx` - AI chat panel
- `src/components/AccountPage.tsx` - the user's name, password, account deletion
- `src/components/UsersPage.tsx` - user administration
- `src/components/ui.tsx` - shared pieces: button styles, `Field`, `Dialog`, `ConfirmDialog`, `Menu`, `Avatar`
- `src/lib/kanban.ts` - board types and pure functions (`moveCard`, `shiftColumn`, `boardProgress`, `isOverdue`, `matchesFilter`)
- `src/lib/api.ts` - calls to the backend under `/api`; they throw `ApiError` (`src/lib/api-error.ts`) with the server's message
- `src/lib/route.ts` - the page kept in the URL hash: `#/boards`, `#/boards/3`, `#/account`, `#/users`

## Board data

```ts
type BoardData = {
  columns: { id: string; title: string; cardIds: string[]; wipLimit: number | null; done: boolean }[];
  cards: Record<string, Card>;
};
type Card = {
  id: string; title: string; details: string;
  priority: "none" | "low" | "medium" | "high" | "urgent";
  dueDate: string | null;            // YYYY-MM-DD
  labels: string[];
  assignee: string | null;           // a username
  checklist: { id: string; text: string; done: boolean }[];
};
```

Column order and card order are the array orders. The backend stores and returns exactly this shape.

## State and saving

`KanbanBoard` holds the board in React state. An effect saves the whole board with `PUT /api/boards/{id}` after every change, together with the version it was edited from; saves are queued so they reach the server in order. A board that came from the server (initial load or an AI update) is not saved back. When the server answers 409 (someone else saved first), the board is reloaded and a notice is shown.

Every change pushes the previous board on a history list; Undo (button or Ctrl+Z) pops it, which is saved like any other change.

Filters only choose which cards are rendered; they never change the board.

Drag and drop uses `@dnd-kit`; `moveCard` in `src/lib/kanban.ts` computes the new column layout on drop. A viewer gets the same page with every editing control removed.

## Tests

- `npm run test:unit` - Vitest with Testing Library (jsdom). Tests sit next to the code as `*.test.ts(x)`, mock `src/lib/api.ts`, and use the data in `src/test/fixtures.ts`.
- `npm run test:e2e` - Playwright, in `tests/`. It builds the frontend and starts the backend with `uv` on port 8010 with a throwaway database, so `uv` must be installed.

## Conventions

- Colors come from the CSS variables in `globals.css`; do not hardcode new colors.
- Elements used by tests carry `data-testid` (`column-<id>`, `card-<id>`, `board-<id>`, `user-<username>`).
- Text is written for people new to Kanban: plain words, and a `ConfirmDialog` before anything that cannot be undone.
