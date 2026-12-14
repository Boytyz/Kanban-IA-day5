import { useEffect, useState, type FormEvent } from "react";
import clsx from "clsx";
import { ErrorScreen } from "@/components/ErrorScreen";
import { DotsIcon, PlusIcon } from "@/components/icons";
import {
  ConfirmDialog,
  Dialog,
  ErrorText,
  Field,
  Menu,
  MenuItem,
  inputClassName,
  primaryButton,
  secondaryButton,
} from "@/components/ui";
import {
  createBoard,
  deleteBoard,
  duplicateBoard,
  listBoards,
  listTemplates,
  updateBoardMeta,
} from "@/lib/api";
import type { ApiError } from "@/lib/api-error";
import { percent, type BoardSummary, type Template } from "@/lib/kanban";
import { navigate, routeHref } from "@/lib/route";

const roleText = (board: BoardSummary) =>
  board.role === "owner"
    ? null
    : `Shared by ${board.owner} - you can ${board.role === "editor" ? "edit" : "view"}`;

type NewBoardDialogProps = {
  onClose: () => void;
};

const NewBoardDialog = ({ onClose }: NewBoardDialogProps) => {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [template, setTemplate] = useState("basic");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listTemplates().then(setTemplates, () => setError("Could not load the templates."));
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      const created = await createBoard(name.trim(), description.trim(), template);
      navigate({ page: "board", boardId: created.id });
    } catch (caught) {
      setError((caught as ApiError).message);
    }
  };

  return (
    <Dialog title="New board" onClose={onClose} wide>
      <form onSubmit={handleSubmit} className="space-y-5">
        <Field label="Board name">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="For example: Website redesign"
            className={inputClassName}
            maxLength={80}
            required
            autoFocus
          />
        </Field>
        <Field label="Description (optional)">
          <input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What is this board for?"
            className={inputClassName}
          />
        </Field>
        <fieldset>
          <legend className="text-xs font-semibold uppercase tracking-[0.15em] text-[var(--gray-text)]">
            Start from
          </legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {templates.map((option) => (
              <label
                key={option.id}
                className={clsx(
                  "cursor-pointer rounded-2xl border p-3 transition",
                  template === option.id
                    ? "border-[var(--primary-blue)] bg-[var(--surface)]"
                    : "border-[var(--stroke-strong)] hover:border-[var(--primary-blue)]"
                )}
              >
                <input
                  type="radio"
                  name="template"
                  value={option.id}
                  checked={template === option.id}
                  onChange={() => setTemplate(option.id)}
                  className="sr-only"
                />
                <span className="block text-sm font-semibold text-[var(--navy-dark)]">
                  {option.name}
                </span>
                <span className="mt-1 block text-xs leading-5 text-[var(--gray-text)]">
                  {option.description}
                </span>
                <span className="mt-2 block text-[11px] font-semibold text-[var(--primary-blue)]">
                  {option.columns.join(" > ")}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryButton}>
            Cancel
          </button>
          <button type="submit" className={primaryButton}>
            Create board
          </button>
        </div>
      </form>
    </Dialog>
  );
};

type EditBoardDialogProps = {
  board: BoardSummary;
  onClose: () => void;
  onSaved: () => void;
};

const EditBoardDialog = ({ board, onClose, onSaved }: EditBoardDialogProps) => {
  const [name, setName] = useState(board.name);
  const [description, setDescription] = useState(board.description);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await updateBoardMeta(board.id, {
        name: name.trim(),
        description: description.trim(),
      });
      onSaved();
    } catch (caught) {
      setError((caught as ApiError).message);
    }
  };

  return (
    <Dialog title="Board details" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <Field label="Board name">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={inputClassName}
            maxLength={80}
            required
            autoFocus
          />
        </Field>
        <Field label="Description">
          <input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className={inputClassName}
          />
        </Field>
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryButton}>
            Cancel
          </button>
          <button type="submit" className={primaryButton}>
            Save
          </button>
        </div>
      </form>
    </Dialog>
  );
};

type BoardTileProps = {
  board: BoardSummary;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
};

const BoardTile = ({ board, onEdit, onDuplicate, onDelete }: BoardTileProps) => {
  const done = percent(board.doneCount, board.cardCount);
  const shared = roleText(board);
  return (
    <article
      data-testid={`board-${board.id}`}
      className="relative flex flex-col rounded-3xl border border-[var(--stroke)] bg-white p-5 shadow-[var(--shadow)] transition hover:border-[var(--primary-blue)]"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-lg font-semibold text-[var(--navy-dark)]">
          {/* The link covers the whole tile; the menu sits above it. */}
          <a
            href={routeHref({ page: "board", boardId: board.id })}
            className="after:absolute after:inset-0 after:rounded-3xl"
          >
            {board.name}
          </a>
        </h2>
        <div className="relative z-[1]">
          <Menu
            label={`Actions for ${board.name}`}
            button={<DotsIcon aria-hidden className="h-4 w-4" />}
          >
            {board.role === "owner" && (
              <MenuItem onClick={onEdit}>Rename or describe</MenuItem>
            )}
            <MenuItem onClick={onDuplicate}>Duplicate</MenuItem>
            {board.role === "owner" && (
              <MenuItem onClick={onDelete} danger>
                Delete
              </MenuItem>
            )}
          </Menu>
        </div>
      </div>
      <p className="mt-2 min-h-[2.5rem] text-sm leading-5 text-[var(--gray-text)]">
        {board.description || "No description."}
      </p>
      {shared && (
        <p className="mt-2 text-xs font-semibold text-[var(--secondary-purple)]">
          {shared}
        </p>
      )}
      <div className="mt-4">
        <div className="flex items-baseline justify-between text-xs font-semibold text-[var(--gray-text)]">
          <span>
            {board.columnCount} column{board.columnCount === 1 ? "" : "s"},{" "}
            {board.cardCount} card{board.cardCount === 1 ? "" : "s"}
          </span>
          <span>{done}% done</span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--stroke)]">
          <div
            className="h-full rounded-full bg-[var(--primary-blue)]"
            style={{ width: `${done}%` }}
          />
        </div>
      </div>
    </article>
  );
};

type Open =
  | { dialog: "new" }
  | { dialog: "edit"; board: BoardSummary }
  | { dialog: "delete"; board: BoardSummary }
  | null;

/** The home page: every board the user owns or was invited to. */
export const BoardsPage = () => {
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [open, setOpen] = useState<Open>(null);
  // Incrementing this reloads the list.
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((key) => key + 1);

  useEffect(() => {
    let cancelled = false;
    listBoards().then(
      (next) => {
        if (!cancelled) setBoards(next);
      },
      () => {
        if (!cancelled) setLoadError(true);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  if (loadError) {
    return (
      <ErrorScreen
        message="Could not load your boards."
        onRetry={() => {
          setLoadError(false);
          reload();
        }}
      />
    );
  }
  if (!boards) {
    return null;
  }

  const closeAndReload = () => {
    setOpen(null);
    reload();
  };

  return (
    <main className="mx-auto max-w-[1500px] px-6 pb-16 pt-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[var(--navy-dark)]">
            Your boards
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-[var(--gray-text)]">
            A board is one project. It holds cards (the tasks) arranged in columns
            (the steps). Open a board to work on it, or create a new one.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen({ dialog: "new" })}
          className={clsx(primaryButton, "flex items-center gap-2 py-3")}
        >
          <PlusIcon aria-hidden className="h-4 w-4" />
          New board
        </button>
      </div>

      {boards.length === 0 ? (
        <p className="mt-10 rounded-3xl border border-dashed border-[var(--stroke-strong)] px-6 py-16 text-center text-sm text-[var(--gray-text)]">
          You have no board yet. Create your first one with &ldquo;New board&rdquo;.
        </p>
      ) : (
        <section
          aria-label="Boards"
          className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {boards.map((board) => (
            <BoardTile
              key={board.id}
              board={board}
              onEdit={() => setOpen({ dialog: "edit", board })}
              onDelete={() => setOpen({ dialog: "delete", board })}
              onDuplicate={() => duplicateBoard(board.id).then(reload)}
            />
          ))}
        </section>
      )}

      {open?.dialog === "new" && <NewBoardDialog onClose={() => setOpen(null)} />}
      {open?.dialog === "edit" && (
        <EditBoardDialog
          board={open.board}
          onClose={() => setOpen(null)}
          onSaved={closeAndReload}
        />
      )}
      {open?.dialog === "delete" && (
        <ConfirmDialog
          title="Delete this board?"
          message={`"${open.board.name}" and its ${open.board.cardCount} card${
            open.board.cardCount === 1 ? "" : "s"
          } will be deleted for everyone. This cannot be undone.`}
          confirmLabel="Delete board"
          onClose={() => setOpen(null)}
          onConfirm={() => deleteBoard(open.board.id).then(closeAndReload)}
        />
      )}
    </main>
  );
};
