export type Priority = "none" | "low" | "medium" | "high" | "urgent";

export type ChecklistItem = {
  id: string;
  text: string;
  done: boolean;
};

export type Card = {
  id: string;
  title: string;
  details: string;
  priority: Priority;
  dueDate: string | null;
  labels: string[];
  assignee: string | null;
  checklist: ChecklistItem[];
};

export type Column = {
  id: string;
  title: string;
  cardIds: string[];
  /** The most cards the column should hold, or null for no limit. */
  wipLimit: number | null;
  /** Cards in a done column count as finished. */
  done: boolean;
};

export type BoardData = {
  columns: Column[];
  cards: Record<string, Card>;
};

export type BoardRole = "owner" | "editor" | "viewer";

export type Member = {
  username: string;
  displayName: string;
  role: BoardRole;
};

export type BoardDetail = {
  id: number;
  name: string;
  description: string;
  role: BoardRole;
  version: number;
  members: Member[];
  board: BoardData;
};

export type BoardSummary = {
  id: number;
  name: string;
  description: string;
  role: BoardRole;
  owner: string;
  columnCount: number;
  cardCount: number;
  doneCount: number;
  updatedAt: string;
};

export type Template = {
  id: string;
  name: string;
  description: string;
  columns: string[];
};

export type Activity = {
  actor: string;
  message: string;
  createdAt: string;
};

export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: "none", label: "No priority" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

export const priorityLabel = (priority: Priority) =>
  PRIORITIES.find((entry) => entry.value === priority)!.label;

export const percent = (done: number, total: number) =>
  total === 0 ? 0 : Math.round((done / total) * 100);

export const createId = (prefix: string) => {
  const randomPart = Math.random().toString(36).slice(2, 8);
  const timePart = Date.now().toString(36);
  return `${prefix}-${randomPart}${timePart}`;
};

export const createCard = (title: string, details = ""): Card => ({
  id: createId("card"),
  title,
  details,
  priority: "none",
  dueDate: null,
  labels: [],
  assignee: null,
  checklist: [],
});

/** Today's date as YYYY-MM-DD in the user's time zone. */
export const todayIso = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
};

/** "2027-01-31" as a short date in the user's locale, for instance "31 Jan". */
export const formatDate = (isoDate: string) =>
  new Date(`${isoDate}T00:00:00`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });

export const createColumn = (title: string): Column => ({
  id: createId("col"),
  title,
  cardIds: [],
  wipLimit: null,
  done: false,
});

/** A card is finished when it sits in a column marked as done. */
export const isDone = (board: BoardData, cardId: string) =>
  board.columns.some((column) => column.done && column.cardIds.includes(cardId));

export const boardProgress = (board: BoardData) => {
  const total = Object.keys(board.cards).length;
  const done = board.columns
    .filter((column) => column.done)
    .reduce((count, column) => count + column.cardIds.length, 0);
  return { total, done, percent: percent(done, total) };
};

export const isOverdue = (board: BoardData, card: Card, today = todayIso()) =>
  card.dueDate !== null && card.dueDate < today && !isDone(board, card.id);

export type CardFilter = {
  text: string;
  priority: Priority | "any";
  /** A username, "any", or "none" for cards nobody is in charge of. */
  assignee: string;
  overdueOnly: boolean;
};

export const noFilter: CardFilter = {
  text: "",
  priority: "any",
  assignee: "any",
  overdueOnly: false,
};

export const isFiltering = (filter: CardFilter) =>
  filter.text.trim() !== "" ||
  filter.priority !== "any" ||
  filter.assignee !== "any" ||
  filter.overdueOnly;

export const matchesFilter = (board: BoardData, card: Card, filter: CardFilter) => {
  const text = filter.text.trim().toLowerCase();
  if (
    text &&
    ![card.title, card.details, ...card.labels].some((value) =>
      value.toLowerCase().includes(text)
    )
  ) {
    return false;
  }
  if (filter.priority !== "any" && card.priority !== filter.priority) {
    return false;
  }
  if (filter.assignee === "none" && card.assignee !== null) {
    return false;
  }
  if (!["any", "none"].includes(filter.assignee) && card.assignee !== filter.assignee) {
    return false;
  }
  return !filter.overdueOnly || isOverdue(board, card);
};

const isColumnId = (columns: Column[], id: string) =>
  columns.some((column) => column.id === id);

const findColumnId = (columns: Column[], id: string) => {
  if (isColumnId(columns, id)) {
    return id;
  }
  return columns.find((column) => column.cardIds.includes(id))?.id;
};

/** Move a card onto another card (taking its place) or onto a column (going last). */
export const moveCard = (
  columns: Column[],
  activeId: string,
  overId: string
): Column[] => {
  const activeColumnId = findColumnId(columns, activeId);
  const overColumnId = findColumnId(columns, overId);

  if (!activeColumnId || !overColumnId) {
    return columns;
  }

  const activeColumn = columns.find((column) => column.id === activeColumnId);
  const overColumn = columns.find((column) => column.id === overColumnId);

  if (!activeColumn || !overColumn) {
    return columns;
  }

  const isOverColumn = isColumnId(columns, overId);

  if (activeColumnId === overColumnId) {
    if (isOverColumn) {
      const nextCardIds = activeColumn.cardIds.filter(
        (cardId) => cardId !== activeId
      );
      nextCardIds.push(activeId);
      return columns.map((column) =>
        column.id === activeColumnId
          ? { ...column, cardIds: nextCardIds }
          : column
      );
    }

    const oldIndex = activeColumn.cardIds.indexOf(activeId);
    const newIndex = activeColumn.cardIds.indexOf(overId);

    if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) {
      return columns;
    }

    const nextCardIds = [...activeColumn.cardIds];
    nextCardIds.splice(oldIndex, 1);
    nextCardIds.splice(newIndex, 0, activeId);

    return columns.map((column) =>
      column.id === activeColumnId
        ? { ...column, cardIds: nextCardIds }
        : column
    );
  }

  const activeIndex = activeColumn.cardIds.indexOf(activeId);
  if (activeIndex === -1) {
    return columns;
  }

  const nextActiveCardIds = [...activeColumn.cardIds];
  nextActiveCardIds.splice(activeIndex, 1);

  const nextOverCardIds = [...overColumn.cardIds];
  if (isOverColumn) {
    nextOverCardIds.push(activeId);
  } else {
    const overIndex = overColumn.cardIds.indexOf(overId);
    const insertIndex = overIndex === -1 ? nextOverCardIds.length : overIndex;
    nextOverCardIds.splice(insertIndex, 0, activeId);
  }

  return columns.map((column) => {
    if (column.id === activeColumnId) {
      return { ...column, cardIds: nextActiveCardIds };
    }
    if (column.id === overColumnId) {
      return { ...column, cardIds: nextOverCardIds };
    }
    return column;
  });
};

/** Put a card at the end of a column (used by the card dialog's column choice). */
export const moveCardToColumn = (
  columns: Column[],
  cardId: string,
  columnId: string
): Column[] =>
  columns.some(
    (column) => column.id === columnId && column.cardIds.includes(cardId)
  )
    ? columns
    : moveCard(columns, cardId, columnId);

/** Move a column one place to the left (-1) or to the right (1). */
export const shiftColumn = (
  columns: Column[],
  columnId: string,
  direction: -1 | 1
): Column[] => {
  const index = columns.findIndex((column) => column.id === columnId);
  const target = index + direction;
  if (index === -1 || target < 0 || target >= columns.length) {
    return columns;
  }
  const next = [...columns];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
};
