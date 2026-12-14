import {
  boardProgress,
  isOverdue,
  matchesFilter,
  moveCard,
  moveCardToColumn,
  noFilter,
  shiftColumn,
  type BoardData,
  type Column,
} from "@/lib/kanban";
import { parseRoute, routeHref } from "@/lib/route";
import { card } from "@/test/fixtures";

const column = (id: string, cardIds: string[], done = false): Column => ({
  id,
  title: id,
  cardIds,
  wipLimit: null,
  done,
});

const baseColumns: Column[] = [
  column("col-a", ["card-1", "card-2"]),
  column("col-b", ["card-3"]),
];

describe("moveCard", () => {
  it("reorders cards in the same column", () => {
    const result = moveCard(baseColumns, "card-2", "card-1");
    expect(result[0].cardIds).toEqual(["card-2", "card-1"]);
  });

  it("moves cards to another column", () => {
    const result = moveCard(baseColumns, "card-2", "card-3");
    expect(result[0].cardIds).toEqual(["card-1"]);
    expect(result[1].cardIds).toEqual(["card-2", "card-3"]);
  });

  it("drops cards to the end of a column", () => {
    const result = moveCard(baseColumns, "card-1", "col-b");
    expect(result[0].cardIds).toEqual(["card-2"]);
    expect(result[1].cardIds).toEqual(["card-3", "card-1"]);
  });
});

describe("moveCardToColumn", () => {
  it("puts the card last in the chosen column", () => {
    const result = moveCardToColumn(baseColumns, "card-1", "col-b");
    expect(result[1].cardIds).toEqual(["card-3", "card-1"]);
  });

  it("leaves the card in place when it is already in that column", () => {
    expect(moveCardToColumn(baseColumns, "card-1", "col-a")).toBe(baseColumns);
  });
});

describe("shiftColumn", () => {
  it("moves a column left or right", () => {
    const ids = (columns: Column[]) => columns.map((entry) => entry.id);
    expect(ids(shiftColumn(baseColumns, "col-a", 1))).toEqual(["col-b", "col-a"]);
    expect(ids(shiftColumn(baseColumns, "col-b", -1))).toEqual(["col-b", "col-a"]);
  });

  it("does nothing at the edges", () => {
    expect(shiftColumn(baseColumns, "col-a", -1)).toBe(baseColumns);
    expect(shiftColumn(baseColumns, "col-b", 1)).toBe(baseColumns);
  });
});

describe("board facts", () => {
  const board: BoardData = {
    columns: [column("todo", ["late", "soon"]), column("done", ["finished"], true)],
    cards: {
      late: card("late", "Pay the invoice", {
        dueDate: "2026-01-10",
        priority: "urgent",
        assignee: "alice",
        labels: ["money"],
      }),
      soon: card("soon", "Book a room", { dueDate: "2026-03-01", details: "For ten" }),
      finished: card("finished", "Send invites", { dueDate: "2026-01-01" }),
    },
  };

  it("counts the cards of done columns as progress", () => {
    expect(boardProgress(board)).toEqual({ total: 3, done: 1, percent: 33 });
    expect(boardProgress({ columns: [], cards: {} }).percent).toBe(0);
  });

  it("calls a card overdue when its date has passed and it is not done", () => {
    const today = "2026-02-01";
    expect(isOverdue(board, board.cards.late, today)).toBe(true);
    expect(isOverdue(board, board.cards.soon, today)).toBe(false);
    // Finished work is never overdue, and a card due today is still on time.
    expect(isOverdue(board, board.cards.finished, today)).toBe(false);
    expect(isOverdue(board, board.cards.late, "2026-01-10")).toBe(false);
  });

  it("filters by text, priority, person and lateness", () => {
    const matching = (filter: Partial<typeof noFilter>) =>
      Object.values(board.cards)
        .filter((entry) => matchesFilter(board, entry, { ...noFilter, ...filter }))
        .map((entry) => entry.id);

    expect(matching({})).toEqual(["late", "soon", "finished"]);
    expect(matching({ text: "INVOICE" })).toEqual(["late"]);
    expect(matching({ text: "ten" })).toEqual(["soon"]); // details
    expect(matching({ text: "money" })).toEqual(["late"]); // labels
    expect(matching({ priority: "urgent" })).toEqual(["late"]);
    expect(matching({ assignee: "alice" })).toEqual(["late"]);
    expect(matching({ assignee: "none" })).toEqual(["soon", "finished"]);
    expect(matching({ priority: "urgent", assignee: "none" })).toEqual([]);
  });
});

describe("routes", () => {
  it("reads the page from the URL hash", () => {
    expect(parseRoute("")).toEqual({ page: "boards" });
    expect(parseRoute("#/boards")).toEqual({ page: "boards" });
    expect(parseRoute("#/boards/12")).toEqual({ page: "board", boardId: 12 });
    expect(parseRoute("#/account")).toEqual({ page: "account" });
    expect(parseRoute("#/users")).toEqual({ page: "users" });
    expect(parseRoute("#/boards/abc")).toEqual({ page: "boards" });
    expect(parseRoute("#/nowhere")).toEqual({ page: "boards" });
  });

  it("writes a page as a hash", () => {
    expect(routeHref({ page: "board", boardId: 12 })).toBe("#/boards/12");
    expect(routeHref({ page: "account" })).toBe("#/account");
  });
});
