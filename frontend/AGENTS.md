# Frontend

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4. Built as a static export (`npm run build` writes `out/`) and served by the FastAPI backend. There is no Next.js server at runtime.

## Layout

- `src/app/layout.tsx` - root layout, fonts (Space Grotesk for display, Manrope for body), metadata
- `src/app/page.tsx` - the single page; renders `App`
- `src/app/globals.css` - Tailwind import and the color scheme as CSS variables
- `src/components/App.tsx` - checks the session, then shows `LoginForm` or `KanbanBoard`
- `src/components/LoginForm.tsx` - sign in form
- `src/components/KanbanBoard.tsx` - owns the board state, drag and drop, saving, and the chat sidebar
- `src/components/KanbanColumn.tsx` - a droppable column with a renamable title
- `src/components/KanbanCard.tsx` - a sortable card with inline edit and remove
- `src/components/KanbanCardPreview.tsx` - the card shown under the cursor while dragging
- `src/components/NewCardForm.tsx` - the add card form at the bottom of a column
- `src/components/ChatSidebar.tsx` - AI chat panel
- `src/lib/kanban.ts` - board types (`Card`, `Column`, `BoardData`), `moveCard`, `createId`
- `src/lib/api.ts` - calls to the backend under `/api`

## Board data

```ts
type BoardData = {
  columns: { id: string; title: string; cardIds: string[] }[];
  cards: Record<string, { id: string; title: string; details: string }>;
};
```

Column order and card order are the array orders. The backend stores and returns exactly this shape.

## State and saving

`KanbanBoard` holds the board in React state. An effect saves the whole board with `PUT /api/board` after every change; saves are queued so they reach the server in order. A board that came from the server (initial load or an AI update) is not saved back.

Drag and drop uses `@dnd-kit`; `moveCard` in `src/lib/kanban.ts` computes the new column layout on drop.

## Tests

- `npm run test:unit` - Vitest with Testing Library (jsdom). Tests sit next to the code as `*.test.ts(x)`, mock `src/lib/api.ts`, and use the board in `src/test/fixtures.ts`.
- `npm run test:e2e` - Playwright, in `tests/`. It builds the frontend and starts the backend with `uv` on port 8010 with a throwaway database, so `uv` must be installed.

## Conventions

- Colors come from the CSS variables in `globals.css`; do not hardcode new colors.
- Elements used by tests carry `data-testid` (`column-<id>`, `card-<id>`).
