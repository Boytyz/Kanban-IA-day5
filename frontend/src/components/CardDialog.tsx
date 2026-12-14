import { useState, type FormEvent } from "react";
import { CloseIcon } from "@/components/icons";
import {
  Dialog,
  Field,
  dangerButton,
  iconButton,
  inputClassName,
  labelClassName,
  primaryButton,
  secondaryButton,
} from "@/components/ui";
import {
  PRIORITIES,
  createId,
  type Card,
  type Column,
  type Member,
  type Priority,
} from "@/lib/kanban";

type CardDialogProps = {
  card: Card;
  /** The id of the column the card is in. */
  columnId: string;
  columns: Column[];
  members: Member[];
  readOnly: boolean;
  onSave: (card: Card, columnId: string) => void;
  onDelete: () => void;
  onClose: () => void;
};

/** "design, web ,design" -> ["design", "web"] */
const parseLabels = (text: string) => [
  ...new Set(
    text
      .split(",")
      .map((label) => label.trim())
      .filter(Boolean)
  ),
];

/** Everything about one card, in a window of its own. */
export const CardDialog = ({
  card,
  columnId,
  columns,
  members,
  readOnly,
  onSave,
  onDelete,
  onClose,
}: CardDialogProps) => {
  const [draft, setDraft] = useState(card);
  const [labels, setLabels] = useState(card.labels.join(", "));
  const [column, setColumn] = useState(columnId);
  const [newItem, setNewItem] = useState("");

  const change = (fields: Partial<Card>) =>
    setDraft((previous) => ({ ...previous, ...fields }));

  const addItem = () => {
    const text = newItem.trim();
    if (!text) {
      return;
    }
    change({
      checklist: [...draft.checklist, { id: createId("item"), text, done: false }],
    });
    setNewItem("");
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.title.trim()) {
      return;
    }
    onSave(
      {
        ...draft,
        title: draft.title.trim(),
        details: draft.details.trim(),
        labels: parseLabels(labels),
      },
      column
    );
  };

  // A person who left the board stays selectable on the cards they had.
  const assignees =
    draft.assignee && !members.some((member) => member.username === draft.assignee)
      ? [...members, { username: draft.assignee, displayName: draft.assignee }]
      : members;
  const checked = draft.checklist.filter((item) => item.done).length;

  return (
    <Dialog title={readOnly ? "Card" : "Edit card"} onClose={onClose} wide>
      <form onSubmit={handleSubmit} className="space-y-5">
        <fieldset disabled={readOnly} className="space-y-5">
          <Field label="Title">
            <input
              value={draft.title}
              onChange={(event) => change({ title: event.target.value })}
              aria-label="Card title"
              className={inputClassName}
              required
              autoFocus
            />
          </Field>
          <Field label="Details">
            <textarea
              value={draft.details}
              onChange={(event) => change({ details: event.target.value })}
              aria-label="Card details"
              rows={4}
              placeholder="Anything useful to do this task"
              className={inputClassName}
            />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Column">
              <select
                value={column}
                onChange={(event) => setColumn(event.target.value)}
                className={inputClassName}
              >
                {columns.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.title}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Priority">
              <select
                value={draft.priority}
                onChange={(event) =>
                  change({ priority: event.target.value as Priority })
                }
                className={inputClassName}
              >
                {PRIORITIES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Due date">
              <input
                type="date"
                value={draft.dueDate ?? ""}
                onChange={(event) => change({ dueDate: event.target.value || null })}
                className={inputClassName}
              />
            </Field>
            <Field label="Person in charge">
              <select
                value={draft.assignee ?? ""}
                onChange={(event) => change({ assignee: event.target.value || null })}
                className={inputClassName}
              >
                <option value="">Nobody</option>
                {assignees.map((member) => (
                  <option key={member.username} value={member.username}>
                    {member.displayName}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Labels" hint="Short words separated by commas, for example: design, urgent.">
            <input
              value={labels}
              onChange={(event) => setLabels(event.target.value)}
              className={inputClassName}
            />
          </Field>
          <div>
            <p className={labelClassName}>
              Checklist
              {draft.checklist.length > 0 && ` (${checked}/${draft.checklist.length})`}
            </p>
            <ul className="mt-2 space-y-1">
              {draft.checklist.map((item) => (
                <li key={item.id} className="flex items-center gap-2">
                  <label className="flex flex-1 items-center gap-3 rounded-xl px-2 py-1.5 text-sm text-[var(--navy-dark)] hover:bg-[var(--surface)]">
                    <input
                      type="checkbox"
                      checked={item.done}
                      onChange={(event) =>
                        change({
                          checklist: draft.checklist.map((other) =>
                            other.id === item.id
                              ? { ...other, done: event.target.checked }
                              : other
                          ),
                        })
                      }
                      className="h-4 w-4 accent-[var(--secondary-purple)]"
                    />
                    <span className={item.done ? "text-[var(--gray-text)] line-through" : ""}>
                      {item.text}
                    </span>
                  </label>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() =>
                        change({
                          checklist: draft.checklist.filter(
                            (other) => other.id !== item.id
                          ),
                        })
                      }
                      aria-label={`Remove ${item.text}`}
                      className={iconButton}
                    >
                      <CloseIcon aria-hidden className="h-4 w-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {!readOnly && (
              <div className="mt-2 flex gap-2">
                <input
                  value={newItem}
                  onChange={(event) => setNewItem(event.target.value)}
                  onKeyDown={(event) => {
                    // Enter adds the step instead of saving the whole card.
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addItem();
                    }
                  }}
                  placeholder="Add a step"
                  aria-label="New checklist step"
                  className={inputClassName}
                />
                <button type="button" onClick={addItem} className={secondaryButton}>
                  Add
                </button>
              </div>
            )}
          </div>
        </fieldset>
        {readOnly ? (
          <div className="flex justify-end">
            <button type="button" onClick={onClose} className={secondaryButton}>
              Close
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={onDelete} className={dangerButton}>
              Delete card
            </button>
            <span className="flex-1" />
            <button type="button" onClick={onClose} className={secondaryButton}>
              Cancel
            </button>
            <button type="submit" className={primaryButton}>
              Save
            </button>
          </div>
        )}
      </form>
    </Dialog>
  );
};
