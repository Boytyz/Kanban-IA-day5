import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import clsx from "clsx";
import { formatDate, priorityLabel, type Card, type Priority } from "@/lib/kanban";
import {
  CalendarIcon,
  ChecklistIcon,
  FlagIcon,
  PencilIcon,
  TrashIcon,
} from "@/components/icons";
import { Avatar, iconButton } from "@/components/ui";

const priorityClassName: Record<Priority, string> = {
  none: "",
  low: "text-[var(--gray-text)]",
  medium: "text-[var(--primary-blue)]",
  high: "text-[var(--warning)]",
  urgent: "text-[var(--danger)]",
};

const badgeClassName =
  "flex items-center gap-1 rounded-full border border-[var(--stroke)] px-2 py-0.5 text-[11px] font-semibold";

type CardFaceProps = {
  card: Card;
  overdue: boolean;
  /** The display name of the person in charge, if any. */
  assigneeName: string | null;
};

/** What a card shows on the board: its title and a line of small facts. */
export const CardFace = ({ card, overdue, assigneeName }: CardFaceProps) => {
  const checked = card.checklist.filter((item) => item.done).length;
  return (
    <>
      {card.labels.length > 0 && (
        <ul aria-label="Labels" className="mb-2 flex flex-wrap gap-1">
          {card.labels.map((label) => (
            <li
              key={label}
              className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--secondary-purple)]"
            >
              {label}
            </li>
          ))}
        </ul>
      )}
      <h4 className="font-display text-base font-semibold text-[var(--navy-dark)]">
        {card.title}
      </h4>
      {card.details && (
        <p className="mt-2 line-clamp-3 whitespace-pre-line text-sm leading-6 text-[var(--gray-text)]">
          {card.details}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {card.priority !== "none" && (
          <span className={clsx(badgeClassName, priorityClassName[card.priority])}>
            <FlagIcon aria-hidden className="h-3 w-3" />
            {priorityLabel(card.priority)}
          </span>
        )}
        {card.dueDate && (
          <span
            className={clsx(
              badgeClassName,
              overdue
                ? "border-[var(--danger)] text-[var(--danger)]"
                : "text-[var(--gray-text)]"
            )}
          >
            <CalendarIcon aria-hidden className="h-3 w-3" />
            {overdue ? "Overdue: " : "Due "}
            {formatDate(card.dueDate)}
          </span>
        )}
        {card.checklist.length > 0 && (
          <span
            className={clsx(
              badgeClassName,
              checked === card.checklist.length
                ? "text-[var(--success)]"
                : "text-[var(--gray-text)]"
            )}
            title="Checklist"
          >
            <ChecklistIcon aria-hidden className="h-3 w-3" />
            {checked}/{card.checklist.length}
          </span>
        )}
        {assigneeName && (
          <span className="ml-auto">
            <Avatar name={assigneeName} />
          </span>
        )}
      </div>
    </>
  );
};

type KanbanCardProps = CardFaceProps & {
  readOnly: boolean;
  onOpen: (cardId: string) => void;
  onDelete: (cardId: string) => void;
};

export const KanbanCard = ({
  card,
  overdue,
  assigneeName,
  readOnly,
  onOpen,
  onDelete,
}: KanbanCardProps) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: card.id, disabled: readOnly });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={clsx(
        "group relative cursor-pointer rounded-2xl border border-transparent bg-white px-4 py-4 shadow-[0_12px_24px_rgba(3,33,71,0.08)]",
        "transition-all duration-150 hover:border-[var(--primary-blue)]",
        isDragging && "opacity-60 shadow-[0_18px_32px_rgba(3,33,71,0.16)]"
      )}
      {...attributes}
      {...listeners}
      onClick={() => onOpen(card.id)}
      data-testid={`card-${card.id}`}
    >
      <CardFace card={card} overdue={overdue} assigneeName={assigneeName} />
      {/* Shown on hover or keyboard focus; a click on the card opens it anyway. */}
      <div className="absolute right-2 top-2 flex gap-1 rounded-full bg-white opacity-0 shadow-[0_4px_12px_rgba(3,33,71,0.12)] transition group-focus-within:opacity-100 group-hover:opacity-100">
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onOpen(card.id);
          }}
          className={iconButton}
          aria-label={`${readOnly ? "Open" : "Edit"} ${card.title}`}
          title={readOnly ? "Open" : "Edit"}
        >
          <PencilIcon aria-hidden className="h-4 w-4" />
        </button>
        {!readOnly && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onDelete(card.id);
            }}
            className={clsx(iconButton, "hover:text-[var(--danger)]")}
            aria-label={`Delete ${card.title}`}
            title="Delete"
          >
            <TrashIcon aria-hidden className="h-4 w-4" />
          </button>
        )}
      </div>
    </article>
  );
};
