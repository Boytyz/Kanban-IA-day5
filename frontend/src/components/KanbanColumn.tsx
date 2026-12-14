import { useState, type FormEvent } from "react";
import clsx from "clsx";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { Card, Column } from "@/lib/kanban";
import { CheckIcon, DotsIcon } from "@/components/icons";
import { KanbanCard } from "@/components/KanbanCard";
import { NewCardForm } from "@/components/NewCardForm";
import {
  Dialog,
  Field,
  Menu,
  MenuItem,
  inputClassName,
  primaryButton,
  secondaryButton,
} from "@/components/ui";

type LimitDialogProps = {
  column: Column;
  onSave: (limit: number | null) => void;
  onClose: () => void;
};

const LimitDialog = ({ column, onSave, onClose }: LimitDialogProps) => {
  const [limit, setLimit] = useState(String(column.wipLimit ?? ""));

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSave(limit === "" ? null : Number(limit));
  };

  return (
    <Dialog title={`Card limit for "${column.title}"`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <p className="text-sm leading-6 text-[var(--gray-text)]">
          A limit keeps a step from piling up: the column turns red when it holds
          more cards than this. Leave empty for no limit.
        </p>
        <Field label="Most cards in this column">
          <input
            type="number"
            min={1}
            value={limit}
            onChange={(event) => setLimit(event.target.value)}
            className={inputClassName}
            autoFocus
          />
        </Field>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryButton}>
            Cancel
          </button>
          <button type="submit" className={primaryButton}>
            Save limit
          </button>
        </div>
      </form>
    </Dialog>
  );
};

type KanbanColumnProps = {
  column: Column;
  /** The cards to show: all of the column's cards, or those matching the filter. */
  cards: Card[];
  readOnly: boolean;
  isFirst: boolean;
  isLast: boolean;
  isOverdue: (card: Card) => boolean;
  assigneeName: (card: Card) => string | null;
  onChange: (columnId: string, change: Partial<Column>) => void;
  onShift: (columnId: string, direction: -1 | 1) => void;
  onDelete: (columnId: string) => void;
  onAddCard: (columnId: string, title: string, details: string) => void;
  onOpenCard: (cardId: string) => void;
  onDeleteCard: (cardId: string) => void;
};

export const KanbanColumn = ({
  column,
  cards,
  readOnly,
  isFirst,
  isLast,
  isOverdue,
  assigneeName,
  onChange,
  onShift,
  onDelete,
  onAddCard,
  onOpenCard,
  onDeleteCard,
}: KanbanColumnProps) => {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  const [editingLimit, setEditingLimit] = useState(false);

  const total = column.cardIds.length;
  const overLimit = column.wipLimit !== null && total > column.wipLimit;
  const shown = cards.length === total ? `${total}` : `${cards.length} of ${total}`;
  const countText =
    column.wipLimit === null
      ? `${shown} card${total === 1 ? "" : "s"}`
      : `${shown} / ${column.wipLimit} cards`;

  return (
    <section
      ref={setNodeRef}
      aria-label={column.title}
      className={clsx(
        "flex min-h-[520px] min-w-[280px] max-w-[420px] flex-1 flex-col rounded-3xl border bg-[var(--surface-strong)] p-4 shadow-[var(--shadow)] transition",
        overLimit ? "border-[var(--danger)]" : "border-[var(--stroke)]",
        isOver && "ring-2 ring-[var(--accent-yellow)]"
      )}
      data-testid={`column-${column.id}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <div
              className={clsx(
                "h-2 w-10 rounded-full",
                column.done ? "bg-[var(--success)]" : "bg-[var(--accent-yellow)]"
              )}
            />
            <span
              className={clsx(
                "text-xs font-semibold uppercase tracking-[0.2em]",
                overLimit ? "text-[var(--danger)]" : "text-[var(--gray-text)]"
              )}
            >
              {countText}
            </span>
          </div>
          <input
            // Uncontrolled: typing stays local; the value is committed on blur or
            // Enter. `key` remounts the input whenever the prop title changes
            // (for instance after an AI update) so the shown value stays in sync.
            key={`${column.id}:${column.title}`}
            defaultValue={column.title}
            readOnly={readOnly}
            onBlur={(event) => {
              if (event.target.value !== column.title) {
                onChange(column.id, { title: event.target.value });
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                event.currentTarget.blur();
              }
            }}
            className="mt-3 w-full bg-transparent font-display text-lg font-semibold text-[var(--navy-dark)] outline-none"
            aria-label="Column title"
          />
          {column.done && (
            <p className="flex items-center gap-1 text-xs font-semibold text-[var(--success)]">
              <CheckIcon aria-hidden className="h-3 w-3" />
              Cards here count as done
            </p>
          )}
        </div>
        {!readOnly && (
          <Menu
            label={`Column options for ${column.title}`}
            button={<DotsIcon aria-hidden className="h-4 w-4" />}
          >
            <MenuItem onClick={() => onShift(column.id, -1)} disabled={isFirst}>
              Move left
            </MenuItem>
            <MenuItem onClick={() => onShift(column.id, 1)} disabled={isLast}>
              Move right
            </MenuItem>
            <MenuItem onClick={() => onChange(column.id, { done: !column.done })}>
              {column.done ? "Not a done column" : "Mark as done column"}
            </MenuItem>
            <MenuItem onClick={() => setEditingLimit(true)}>Set a card limit</MenuItem>
            <MenuItem onClick={() => onDelete(column.id)} danger>
              Delete column
            </MenuItem>
          </Menu>
        )}
      </div>
      <div className="mt-4 flex flex-1 flex-col gap-3">
        <SortableContext
          items={cards.map((card) => card.id)}
          strategy={verticalListSortingStrategy}
        >
          {cards.map((card) => (
            <KanbanCard
              key={card.id}
              card={card}
              overdue={isOverdue(card)}
              assigneeName={assigneeName(card)}
              readOnly={readOnly}
              onOpen={onOpenCard}
              onDelete={onDeleteCard}
            />
          ))}
        </SortableContext>
        {cards.length === 0 && (
          <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-[var(--stroke-strong)] px-3 py-6 text-center text-xs font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]">
            {total === 0 ? "Drop a card here" : "No card matches the filters"}
          </div>
        )}
      </div>
      {!readOnly && (
        <NewCardForm
          onAdd={(title, details) => onAddCard(column.id, title, details)}
        />
      )}
      {editingLimit && (
        <LimitDialog
          column={column}
          onClose={() => setEditingLimit(false)}
          onSave={(limit) => {
            onChange(column.id, { wipLimit: limit });
            setEditingLimit(false);
          }}
        />
      )}
    </section>
  );
};
