"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import clsx from "clsx";
import { ActivityDialog } from "@/components/ActivityDialog";
import { CardDialog } from "@/components/CardDialog";
import { ChatSidebar } from "@/components/ChatSidebar";
import { ErrorScreen } from "@/components/ErrorScreen";
import { FilterBar } from "@/components/FilterBar";
import { KanbanColumn } from "@/components/KanbanColumn";
import { KanbanCardPreview } from "@/components/KanbanCardPreview";
import { ShareDialog } from "@/components/ShareDialog";
import {
  AlertIcon,
  ArrowLeftIcon,
  CheckIcon,
  ClockIcon,
  PlusIcon,
  SparkleIcon,
  SpinnerIcon,
  UsersIcon,
} from "@/components/icons";
import { inputClassName, primaryButton, secondaryButton } from "@/components/ui";
import { getBoard, saveBoard, type Profile } from "@/lib/api";
import { ApiError } from "@/lib/api-error";
import {
  boardProgress,
  createCard,
  createColumn,
  isOverdue,
  matchesFilter,
  moveCard,
  moveCardToColumn,
  noFilter,
  shiftColumn,
  type BoardData,
  type BoardDetail,
  type Card,
  type Column,
} from "@/lib/kanban";
import { navigate, routeHref } from "@/lib/route";

type KanbanBoardProps = {
  boardId: number;
  profile: Profile;
};

type Meta = Pick<BoardDetail, "name" | "description" | "role" | "members">;

const toMeta = ({ name, description, role, members }: BoardDetail): Meta => ({
  name,
  description,
  role,
  members,
});

type SaveState = "idle" | "saving" | "saved" | "error";

const toolButton = clsx(secondaryButton, "flex items-center gap-2");

type SaveBadgeProps = {
  state: SaveState;
  onRetry: () => void;
};

const SaveBadge = ({ state, onRetry }: SaveBadgeProps) => {
  if (state === "idle") {
    return null;
  }
  if (state === "error") {
    return (
      <div
        role="alert"
        className="flex items-center gap-2 rounded-full border border-[var(--danger)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--danger)]"
      >
        <AlertIcon aria-hidden className="h-4 w-4" />
        <span>Save failed</span>
        <button
          type="button"
          onClick={onRetry}
          className="rounded-full border border-[var(--danger)] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide transition hover:bg-[var(--danger)] hover:text-white"
        >
          Retry
        </button>
      </div>
    );
  }
  const Icon = state === "saving" ? SpinnerIcon : CheckIcon;
  return (
    <div
      role="status"
      aria-live="polite"
      className={clsx(
        "flex items-center gap-2 rounded-full border bg-white px-3 py-1.5 text-xs font-semibold transition",
        state === "saving"
          ? "border-[var(--stroke)] text-[var(--gray-text)]"
          : "border-[var(--success)] text-[var(--success)]"
      )}
    >
      <Icon aria-hidden className="h-4 w-4" />
      <span>{state === "saving" ? "Saving..." : "Saved"}</span>
    </div>
  );
};

const AddColumn = ({ onAdd }: { onAdd: (title: string) => void }) => {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim()) {
      return;
    }
    onAdd(title.trim());
    setTitle("");
    setOpen(false);
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-14 min-w-[200px] items-center justify-center gap-2 rounded-3xl border border-dashed border-[var(--stroke-strong)] px-4 text-xs font-semibold uppercase tracking-wide text-[var(--primary-blue)] transition hover:border-[var(--primary-blue)]"
      >
        <PlusIcon aria-hidden className="h-4 w-4" />
        Add column
      </button>
    );
  }
  return (
    <form
      onSubmit={handleSubmit}
      className="min-w-[240px] space-y-3 self-start rounded-3xl border border-[var(--stroke)] bg-white p-4"
    >
      <input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Column title"
        aria-label="New column title"
        className={inputClassName}
        required
        autoFocus
      />
      <div className="flex gap-2">
        <button type="submit" className={primaryButton}>
          Add
        </button>
        <button type="button" onClick={() => setOpen(false)} className={secondaryButton}>
          Cancel
        </button>
      </div>
    </form>
  );
};

export const KanbanBoard = ({ boardId, profile }: KanbanBoardProps) => {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [board, setBoard] = useState<BoardData | null>(null);
  // Earlier states of the board, most recent last: what "Undo" goes back to.
  const [history, setHistory] = useState<BoardData[]>([]);
  const [loadError, setLoadError] = useState<"missing" | "failed" | null>(null);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [openCardId, setOpenCardId] = useState<string | null>(null);
  const [panel, setPanel] = useState<"share" | "activity" | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [filter, setFilter] = useState(noFilter);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [conflict, setConflict] = useState(false);
  // Incrementing this re-runs the board load effect.
  const [reloadKey, setReloadKey] = useState(0);
  // The board the server already has: the last one loaded, saved or returned by the AI.
  const serverBoard = useRef<BoardData | null>(null);
  // The version of the board on the server, as far as this page knows.
  const version = useRef(0);
  // Saves run one after another so an older board can never overwrite a newer one.
  const saveQueue = useRef(Promise.resolve());

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    // Makes drag and drop reachable by keyboard: Tab to focus a card, Space to
    // pick it up, arrow keys to move, Space to drop.
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Shows a board the assistant changed and saved. It can be undone like any change.
  const showAssistantBoard = useCallback((next: BoardData, nextVersion: number) => {
    const previous = serverBoard.current;
    serverBoard.current = next;
    version.current = nextVersion;
    if (previous) {
      setHistory((entries) => [...entries.slice(-49), previous]);
    }
    setBoard(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    getBoard(boardId).then(
      (detail) => {
        if (cancelled) return;
        setMeta(toMeta(detail));
        serverBoard.current = detail.board;
        version.current = detail.version;
        setHistory([]);
        setBoard(detail.board);
      },
      (error) => {
        if (cancelled) return;
        const missing = error instanceof ApiError && error.status === 404;
        setLoadError(missing ? "missing" : "failed");
      }
    );
    return () => {
      cancelled = true;
    };
  }, [boardId, reloadKey]);

  const enqueueSave = useCallback(
    (pending: BoardData) => {
      saveQueue.current = saveQueue.current
        .catch(() => {})
        .then(() => {
          setSaveState("saving");
          return saveBoard(boardId, pending, version.current);
        })
        .then(
          (nextVersion) => {
            version.current = nextVersion;
            setSaveState("saved");
          },
          (error) => {
            if (error instanceof ApiError && error.status === 409) {
              // Someone else saved first: show their board instead of overwriting it.
              setSaveState("idle");
              setConflict(true);
              setReloadKey((key) => key + 1);
            } else {
              setSaveState("error");
            }
          }
        );
    },
    [boardId]
  );

  // Clear the "saved" badge after a moment so it does not stay on screen.
  useEffect(() => {
    if (saveState !== "saved") {
      return;
    }
    const timeout = setTimeout(() => setSaveState("idle"), 1500);
    return () => clearTimeout(timeout);
  }, [saveState]);

  useEffect(() => {
    if (!board || board === serverBoard.current) {
      return;
    }
    serverBoard.current = board;
    enqueueSave(board);
  }, [board, enqueueSave]);

  const readOnly = meta?.role === "viewer";

  const undo = useCallback(() => {
    const previous = history.at(-1);
    if (previous) {
      setBoard(previous);
      setHistory(history.slice(0, -1));
    }
  }, [history]);

  // Keyboard shortcuts: `/` toggles the assistant, Escape closes it, Ctrl+Z
  // undoes. Ignored while the user is typing in a field.
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;
      if (event.key === "Escape") {
        setChatOpen(false);
      } else if (typing) {
        return;
      } else if (event.key === "/") {
        event.preventDefault();
        setChatOpen((open) => !open);
      } else if (event.key === "z" && (event.ctrlKey || event.metaKey) && !readOnly) {
        event.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [undo, readOnly]);

  if (loadError === "missing") {
    return (
      <ErrorScreen
        title="Board not found"
        message="This board does not exist, or it is not shared with you."
        actionLabel="Back to your boards"
        onRetry={() => navigate({ page: "boards" })}
      />
    );
  }
  if (loadError) {
    return (
      <ErrorScreen
        message="Could not load your board."
        onRetry={() => {
          setLoadError(null);
          setReloadKey((key) => key + 1);
        }}
      />
    );
  }
  if (!board || !meta) {
    return null;
  }

  const updateBoard = (change: (current: BoardData) => BoardData) => {
    const next = change(board);
    if (next === board) {
      return;
    }
    setConflict(false);
    setHistory((entries) => [...entries.slice(-49), board]);
    setBoard(next);
  };

  const updateColumns = (change: (columns: Column[]) => Column[]) =>
    updateBoard((current) => {
      const columns = change(current.columns);
      return columns === current.columns ? current : { ...current, columns };
    });

  const refreshMeta = async () => setMeta(toMeta(await getBoard(boardId)));

  const handleDragStart = (event: DragStartEvent) => {
    setActiveCardId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveCardId(null);
    if (!over || active.id === over.id) {
      return;
    }
    updateColumns((columns) =>
      moveCard(columns, active.id as string, over.id as string)
    );
  };

  const handleChangeColumn = (columnId: string, change: Partial<Column>) =>
    updateColumns((columns) =>
      columns.map((column) =>
        column.id === columnId ? { ...column, ...change } : column
      )
    );

  const handleDeleteColumn = (columnId: string) =>
    updateBoard((current) => {
      const removed = current.columns.find((column) => column.id === columnId)!;
      return {
        columns: current.columns.filter((column) => column.id !== columnId),
        cards: Object.fromEntries(
          Object.entries(current.cards).filter(
            ([cardId]) => !removed.cardIds.includes(cardId)
          )
        ),
      };
    });

  const handleAddCard = (columnId: string, title: string, details: string) => {
    const card = createCard(title, details);
    updateBoard((current) => ({
      cards: { ...current.cards, [card.id]: card },
      columns: current.columns.map((column) =>
        column.id === columnId
          ? { ...column, cardIds: [...column.cardIds, card.id] }
          : column
      ),
    }));
  };

  const handleSaveCard = (card: Card, columnId: string) => {
    updateBoard((current) => ({
      cards: { ...current.cards, [card.id]: card },
      columns: moveCardToColumn(current.columns, card.id, columnId),
    }));
    setOpenCardId(null);
  };

  const handleDeleteCard = (cardId: string) => {
    updateBoard((current) => ({
      cards: Object.fromEntries(
        Object.entries(current.cards).filter(([id]) => id !== cardId)
      ),
      columns: current.columns.map((column) =>
        column.cardIds.includes(cardId)
          ? { ...column, cardIds: column.cardIds.filter((id) => id !== cardId) }
          : column
      ),
    }));
    setOpenCardId(null);
  };

  const assigneeName = (card: Card) =>
    card.assignee === null
      ? null
      : (meta.members.find((member) => member.username === card.assignee)
          ?.displayName ?? card.assignee);

  const activeCard = activeCardId ? board.cards[activeCardId] : null;
  const openCard = openCardId ? board.cards[openCardId] : null;
  const progress = boardProgress(board);

  return (
    <div className={clsx("transition-[padding]", chatOpen && "lg:pr-[380px]")}>
      <main className="mx-auto flex max-w-[1500px] flex-col gap-6 px-6 pb-16 pt-8">
        <header className="flex flex-col gap-5 rounded-[32px] border border-[var(--stroke)] bg-white/80 p-6 shadow-[var(--shadow)] backdrop-blur">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="min-w-0">
              <a
                href={routeHref({ page: "boards" })}
                className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--primary-blue)] hover:underline"
              >
                <ArrowLeftIcon aria-hidden className="h-3 w-3" />
                All boards
              </a>
              <h1 className="mt-3 font-display text-3xl font-semibold text-[var(--navy-dark)]">
                {meta.name}
              </h1>
              {meta.description && (
                <p className="mt-2 max-w-xl text-sm leading-6 text-[var(--gray-text)]">
                  {meta.description}
                </p>
              )}
              {readOnly && (
                <p className="mt-3 inline-block rounded-full bg-[var(--surface)] px-3 py-1 text-xs font-semibold text-[var(--secondary-purple)]">
                  You can view this board but not change it.
                </p>
              )}
            </div>
            <div className="min-w-[220px] rounded-2xl border border-[var(--stroke)] bg-[var(--surface)] px-5 py-4">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[var(--gray-text)]">
                  Progress
                </p>
                <p className="text-xs font-semibold text-[var(--gray-text)]">
                  <span className="text-[var(--navy-dark)]">{progress.done}</span>
                  {" / "}
                  {progress.total}
                </p>
              </div>
              <div
                role="progressbar"
                aria-label="Cards done"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress.percent}
                className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--stroke)]"
              >
                <div
                  className="h-full rounded-full bg-[var(--primary-blue)] transition-[width] duration-500"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-[var(--gray-text)]">
                {progress.percent}% of the cards are done
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <FilterBar filter={filter} members={meta.members} onChange={setFilter} />
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <SaveBadge
                state={saveState}
                onRetry={() => enqueueSave(board)}
              />
              {!readOnly && (
                <button
                  type="button"
                  onClick={undo}
                  disabled={history.length === 0}
                  title="Undo the last change (Ctrl+Z)"
                  className={toolButton}
                >
                  Undo
                </button>
              )}
              <button
                type="button"
                onClick={() => setPanel("activity")}
                className={toolButton}
              >
                <ClockIcon aria-hidden className="h-4 w-4" />
                Activity
              </button>
              <button
                type="button"
                onClick={() => setPanel("share")}
                className={toolButton}
              >
                <UsersIcon aria-hidden className="h-4 w-4" />
                Share
                {meta.members.length > 1 && ` (${meta.members.length})`}
              </button>
              <button
                type="button"
                onClick={() => setChatOpen((open) => !open)}
                aria-label="AI assistant"
                aria-pressed={chatOpen}
                title="AI assistant (press /)"
                className={clsx(primaryButton, "flex items-center gap-2")}
              >
                <SparkleIcon aria-hidden className="h-4 w-4" />
                Assistant
              </button>
            </div>
          </div>
        </header>

        {conflict && (
          <p
            role="alert"
            className="rounded-2xl border border-[var(--warning)] bg-white px-4 py-3 text-sm font-medium text-[var(--warning)]"
          >
            Someone else changed this board at the same time. It was reloaded, and
            your last change was not kept.
          </p>
        )}

        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <section aria-label="Columns" className="flex gap-6 overflow-x-auto pb-4">
            {board.columns.map((column, index) => (
              <KanbanColumn
                key={column.id}
                column={column}
                cards={column.cardIds
                  .map((cardId) => board.cards[cardId])
                  .filter((card) => matchesFilter(board, card, filter))}
                readOnly={readOnly}
                isFirst={index === 0}
                isLast={index === board.columns.length - 1}
                isOverdue={(card) => isOverdue(board, card)}
                assigneeName={assigneeName}
                onChange={handleChangeColumn}
                onShift={(columnId, direction) =>
                  updateColumns((columns) => shiftColumn(columns, columnId, direction))
                }
                onDelete={handleDeleteColumn}
                onAddCard={handleAddCard}
                onOpenCard={setOpenCardId}
                onDeleteCard={handleDeleteCard}
              />
            ))}
            {!readOnly && (
              <AddColumn
                onAdd={(title) =>
                  updateColumns((columns) => [...columns, createColumn(title)])
                }
              />
            )}
          </section>
          <DragOverlay>
            {activeCard ? (
              <div className="w-[260px]">
                <KanbanCardPreview
                  card={activeCard}
                  overdue={isOverdue(board, activeCard)}
                  assigneeName={assigneeName(activeCard)}
                />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </main>

      {openCard && (
        <CardDialog
          // A fresh dialog for each card, and after each change from elsewhere.
          key={openCard.id}
          card={openCard}
          columnId={
            board.columns.find((column) => column.cardIds.includes(openCard.id))!.id
          }
          columns={board.columns}
          members={meta.members}
          readOnly={readOnly}
          onSave={handleSaveCard}
          onDelete={() => handleDeleteCard(openCard.id)}
          onClose={() => setOpenCardId(null)}
        />
      )}
      {panel === "share" && (
        <ShareDialog
          boardId={boardId}
          members={meta.members}
          username={profile.username}
          role={meta.role}
          onChange={refreshMeta}
          onLeft={() => navigate({ page: "boards" })}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === "activity" && (
        <ActivityDialog boardId={boardId} onClose={() => setPanel(null)} />
      )}

      <ChatSidebar
        boardId={boardId}
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        onBoardUpdate={showAssistantBoard}
      />
    </div>
  );
};
