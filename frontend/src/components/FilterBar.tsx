import { SearchIcon } from "@/components/icons";
import {
  PRIORITIES,
  isFiltering,
  noFilter,
  type CardFilter,
  type Member,
  type Priority,
} from "@/lib/kanban";

type FilterBarProps = {
  filter: CardFilter;
  members: Member[];
  onChange: (filter: CardFilter) => void;
};

const selectClassName =
  "rounded-full border border-[var(--stroke-strong)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--navy-dark)] outline-none focus:border-[var(--primary-blue)]";

/** Narrows the cards shown on the board. Nothing is changed on the board itself. */
export const FilterBar = ({ filter, members, onChange }: FilterBarProps) => (
  <div role="search" aria-label="Filter cards" className="flex flex-wrap items-center gap-2">
    <label className="flex items-center gap-2 rounded-full border border-[var(--stroke-strong)] bg-white px-3 py-1.5 focus-within:border-[var(--primary-blue)]">
      <SearchIcon aria-hidden className="h-4 w-4 text-[var(--gray-text)]" />
      <input
        type="search"
        value={filter.text}
        onChange={(event) => onChange({ ...filter, text: event.target.value })}
        placeholder="Search cards"
        aria-label="Search cards"
        className="w-36 bg-transparent text-xs font-semibold text-[var(--navy-dark)] outline-none"
      />
    </label>
    <select
      value={filter.priority}
      aria-label="Filter by priority"
      onChange={(event) =>
        onChange({ ...filter, priority: event.target.value as Priority | "any" })
      }
      className={selectClassName}
    >
      <option value="any">Any priority</option>
      {PRIORITIES.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
    <select
      value={filter.assignee}
      aria-label="Filter by person"
      onChange={(event) => onChange({ ...filter, assignee: event.target.value })}
      className={selectClassName}
    >
      <option value="any">Anyone</option>
      <option value="none">Nobody in charge</option>
      {members.map((member) => (
        <option key={member.username} value={member.username}>
          {member.displayName}
        </option>
      ))}
    </select>
    <label className="flex items-center gap-2 text-xs font-semibold text-[var(--navy-dark)]">
      <input
        type="checkbox"
        checked={filter.overdueOnly}
        onChange={(event) => onChange({ ...filter, overdueOnly: event.target.checked })}
        className="h-4 w-4 accent-[var(--secondary-purple)]"
      />
      Overdue only
    </label>
    {isFiltering(filter) && (
      <button
        type="button"
        onClick={() => onChange(noFilter)}
        className="text-xs font-semibold text-[var(--primary-blue)] hover:underline"
      >
        Clear filters
      </button>
    )}
  </div>
);
