import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/components/KanbanBoard";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api-error";
import type { BoardData, BoardDetail } from "@/lib/kanban";
import { card, sampleBoard, sampleDetail, sampleProfile } from "@/test/fixtures";

vi.mock("@/lib/api");

const renderBoard = async (detail: BoardDetail = sampleDetail) => {
  vi.mocked(api.getBoard).mockResolvedValue(detail);
  render(<KanbanBoard boardId={detail.id} profile={sampleProfile} />);
  await screen.findByRole("heading", { name: detail.name });
};

const getFirstColumn = () => screen.getAllByTestId(/column-/i)[0];

const columnTitles = () =>
  screen
    .getAllByLabelText("Column title")
    .map((input) => (input as HTMLInputElement).value);

const lastSavedBoard = async (): Promise<BoardData> => {
  await waitFor(() => expect(api.saveBoard).toHaveBeenCalled());
  return vi.mocked(api.saveBoard).mock.lastCall![1];
};

const addCard = async (column: HTMLElement, title: string, details = "") => {
  await userEvent.click(within(column).getByRole("button", { name: /add a card/i }));
  await userEvent.type(within(column).getByPlaceholderText(/card title/i), title);
  if (details) {
    await userEvent.type(within(column).getByPlaceholderText(/details/i), details);
  }
  await userEvent.click(within(column).getByRole("button", { name: /add card/i }));
};

const columnMenu = async (title: string, item: string) => {
  await userEvent.click(
    screen.getByRole("button", { name: `Column options for ${title}` })
  );
  await userEvent.click(screen.getByRole("menuitem", { name: item }));
};

describe("KanbanBoard", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    // Each save answers with the next version, as the server does.
    vi.mocked(api.saveBoard).mockImplementation(
      async (_boardId, _board, version) => version + 1
    );
  });

  it("renders the board loaded from the server", async () => {
    await renderBoard();
    expect(api.getBoard).toHaveBeenCalledWith(7);
    expect(screen.getAllByTestId(/column-/i)).toHaveLength(5);
    expect(screen.getByText("Align roadmap themes")).toBeInTheDocument();
    expect(screen.getByText("What we build next.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All boards" })).toHaveAttribute(
      "href",
      "#/boards"
    );
  });

  it("does not save a board that was just loaded", async () => {
    await renderBoard();
    expect(api.saveBoard).not.toHaveBeenCalled();
  });

  it("renames a column and saves it on blur", async () => {
    await renderBoard();
    const input = within(getFirstColumn()).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "New Name");

    expect(input).toHaveValue("New Name");
    // Typing alone must not save; the committed value is sent on blur.
    expect(api.saveBoard).not.toHaveBeenCalled();

    fireEvent.blur(input);
    await waitFor(async () =>
      expect((await lastSavedBoard()).columns[0].title).toBe("New Name")
    );
  });

  it("does not save when the column title is unchanged", async () => {
    await renderBoard();
    const input = within(getFirstColumn()).getByLabelText("Column title");
    input.focus();
    fireEvent.blur(input);
    expect(api.saveBoard).not.toHaveBeenCalled();
  });

  it("adds a card and saves it", async () => {
    await renderBoard();
    const column = getFirstColumn();
    await addCard(column, "New card", "Notes");

    expect(within(column).getByText("New card")).toBeInTheDocument();
    const saved = await lastSavedBoard();
    const newId = saved.columns[0].cardIds.at(-1)!;
    expect(saved.columns[0].cardIds).toHaveLength(3);
    expect(saved.cards[newId]).toEqual(card(newId, "New card", { details: "Notes" }));
  });

  it("sends the board id and the version it was edited from", async () => {
    await renderBoard();
    await addCard(getFirstColumn(), "First");
    await waitFor(() => expect(api.saveBoard).toHaveBeenCalledTimes(1));
    await addCard(getFirstColumn(), "Second");
    await waitFor(() => expect(api.saveBoard).toHaveBeenCalledTimes(2));

    const calls = vi.mocked(api.saveBoard).mock.calls;
    expect([calls[0][0], calls[0][2]]).toEqual([7, 3]);
    expect([calls[1][0], calls[1][2]]).toEqual([7, 4]);
  });

  it("edits every field of a card in its dialog", async () => {
    await renderBoard();
    await userEvent.click(
      screen.getByRole("button", { name: "Edit Align roadmap themes" })
    );
    const dialog = screen.getByRole("dialog", { name: "Edit card" });
    const field = (label: string | RegExp) => within(dialog).getByLabelText(label);

    expect(field("Card title")).toHaveValue("Align roadmap themes");
    await userEvent.clear(field("Card title"));
    await userEvent.type(field("Card title"), "Updated title");
    await userEvent.clear(field("Card details"));
    await userEvent.type(field("Card details"), "Updated details");
    await userEvent.selectOptions(field("Column"), "Review");
    await userEvent.selectOptions(field("Priority"), "High");
    fireEvent.change(field("Due date"), { target: { value: "2027-01-31" } });
    await userEvent.selectOptions(field("Person in charge"), "Alice Martin");
    await userEvent.type(field("Labels"), "design, web, design");
    await userEvent.type(field("New checklist step"), "Sketch{Enter}");
    await userEvent.type(field("New checklist step"), "Review");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    await userEvent.click(within(dialog).getByRole("checkbox", { name: "Sketch" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const review = screen.getByTestId("column-col-review");
    expect(within(review).getByText("Updated title")).toBeInTheDocument();
    expect(within(review).getByText("High")).toBeInTheDocument();
    expect(within(review).getByText("1/2")).toBeInTheDocument();

    const saved = await lastSavedBoard();
    expect(saved.columns[0].cardIds).toEqual(["card-2"]);
    expect(saved.columns[3].cardIds).toEqual(["card-1"]);
    expect(saved.cards["card-1"]).toMatchObject({
      title: "Updated title",
      details: "Updated details",
      priority: "high",
      dueDate: "2027-01-31",
      assignee: "alice",
      labels: ["design", "web"],
    });
    expect(
      saved.cards["card-1"].checklist.map((item) => [item.text, item.done])
    ).toEqual([
      ["Sketch", true],
      ["Review", false],
    ]);
    // The whole edit is one change, so one save.
    expect(api.saveBoard).toHaveBeenCalledTimes(1);
  });

  it("opens a card by clicking it and cancels without changing it", async () => {
    await renderBoard();
    await userEvent.click(screen.getByText("Align roadmap themes"));
    await userEvent.type(screen.getByLabelText("Card title"), " extra");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Align roadmap themes")).toBeInTheDocument();
    expect(api.saveBoard).not.toHaveBeenCalled();
  });

  it("removes a card and saves it", async () => {
    await renderBoard();
    await userEvent.click(
      screen.getByRole("button", { name: "Delete Align roadmap themes" })
    );

    expect(screen.queryByText("Align roadmap themes")).not.toBeInTheDocument();
    const saved = await lastSavedBoard();
    expect(saved.columns[0].cardIds).toEqual(["card-2"]);
    expect(saved.cards["card-1"]).toBeUndefined();
  });

  it("undoes the last change", async () => {
    await renderBoard();
    const undo = screen.getByRole("button", { name: "Undo" });
    expect(undo).toBeDisabled();

    await userEvent.click(
      screen.getByRole("button", { name: "Delete Align roadmap themes" })
    );
    expect(screen.queryByText("Align roadmap themes")).not.toBeInTheDocument();

    await userEvent.click(undo);
    expect(screen.getByText("Align roadmap themes")).toBeInTheDocument();
    expect(undo).toBeDisabled();
    await waitFor(() => expect(api.saveBoard).toHaveBeenCalledTimes(2));
    expect(await lastSavedBoard()).toEqual(sampleBoard);
  });

  it("adds, moves, marks and deletes columns", async () => {
    await renderBoard();

    await userEvent.click(screen.getByRole("button", { name: "Add column" }));
    await userEvent.type(screen.getByLabelText("New column title"), "Archive{Enter}");
    expect(columnTitles()).toEqual([
      "Backlog", "Discovery", "In Progress", "Review", "Done", "Archive",
    ]);

    await columnMenu("Archive", "Move left");
    await columnMenu("Archive", "Mark as done column");
    expect(columnTitles().slice(-2)).toEqual(["Archive", "Done"]);
    let saved = await lastSavedBoard();
    expect(saved.columns[4]).toMatchObject({ title: "Archive", done: true, cardIds: [] });

    // Deleting a column deletes its cards with it.
    await columnMenu("Backlog", "Delete column");
    expect(columnTitles()[0]).toBe("Discovery");
    await waitFor(async () => {
      saved = await lastSavedBoard();
      expect(Object.keys(saved.cards)).toEqual(["card-3"]);
    });
  });

  it("cannot move the first column further left", async () => {
    await renderBoard();
    await userEvent.click(
      screen.getByRole("button", { name: "Column options for Backlog" })
    );
    expect(screen.getByRole("menuitem", { name: "Move left" })).toBeDisabled();
    expect(screen.getByRole("menuitem", { name: "Move right" })).toBeEnabled();
  });

  it("warns when a column holds more cards than its limit", async () => {
    await renderBoard();
    const backlog = getFirstColumn();
    expect(backlog).toHaveTextContent("2 cards");

    await columnMenu("Backlog", "Set a card limit");
    await userEvent.type(screen.getByLabelText("Most cards in this column"), "1");
    await userEvent.click(screen.getByRole("button", { name: "Save limit" }));

    expect(backlog).toHaveTextContent("2 / 1 cards");
    expect((await lastSavedBoard()).columns[0].wipLimit).toBe(1);
  });

  it("counts the cards of done columns as progress", async () => {
    await renderBoard({
      ...sampleDetail,
      board: {
        ...sampleBoard,
        columns: sampleBoard.columns.map((column) =>
          column.id === "col-done" ? { ...column, cardIds: ["card-3"] } : column
        ).map((column) =>
          column.id === "col-discovery" ? { ...column, cardIds: [] } : column
        ),
      },
    });
    expect(screen.getByRole("progressbar", { name: "Cards done" })).toHaveAttribute(
      "aria-valuenow",
      "33"
    );
  });

  it("filters the cards shown without changing the board", async () => {
    await renderBoard({
      ...sampleDetail,
      board: {
        ...sampleBoard,
        cards: {
          ...sampleBoard.cards,
          "card-2": card("card-2", "Gather customer signals", {
            priority: "urgent",
            assignee: "alice",
            dueDate: "2020-01-01",
          }),
        },
      },
    });
    const visible = () =>
      screen.getAllByTestId(/^card-/).map((element) => element.dataset.testid);

    await userEvent.type(screen.getByLabelText("Search cards"), "roadmap");
    expect(visible()).toEqual(["card-card-1"]);
    expect(getFirstColumn()).toHaveTextContent("1 of 2 cards");

    await userEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(visible()).toHaveLength(3);

    await userEvent.selectOptions(screen.getByLabelText("Filter by priority"), "Urgent");
    expect(visible()).toEqual(["card-card-2"]);
    await userEvent.selectOptions(screen.getByLabelText("Filter by priority"), "Any priority");

    await userEvent.selectOptions(screen.getByLabelText("Filter by person"), "Alice Martin");
    expect(visible()).toEqual(["card-card-2"]);
    await userEvent.selectOptions(screen.getByLabelText("Filter by person"), "Anyone");

    await userEvent.click(screen.getByLabelText("Overdue only"));
    expect(visible()).toEqual(["card-card-2"]);
    expect(screen.getByText(/Overdue:/)).toBeInTheDocument();

    expect(api.saveBoard).not.toHaveBeenCalled();
  });

  it("lets a viewer read but not change the board", async () => {
    await renderBoard({ ...sampleDetail, role: "viewer" });

    expect(screen.getByText(/You can view this board/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /add a card/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add column" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Delete / })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Column options/ })).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Open Align roadmap themes" })
    );
    const dialog = screen.getByRole("dialog", { name: "Card" });
    expect(within(dialog).getByLabelText("Card title")).toBeDisabled();
    expect(within(dialog).queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
  });

  it("saves changes in the order they were made", async () => {
    const titles: string[] = [];
    vi.mocked(api.saveBoard).mockImplementation(async (_id, board, version) => {
      // Earlier saves are slower, so unordered saves would finish out of order.
      await new Promise((resolve) => setTimeout(resolve, 30 - titles.length * 10));
      titles.push(board.columns[0].title);
      return version + 1;
    });
    await renderBoard();
    const getInput = () =>
      within(getFirstColumn()).getByLabelText("Column title") as HTMLInputElement;

    const first = getInput();
    await userEvent.type(first, "1");
    fireEvent.blur(first);
    // The uncontrolled input is remounted when the committed title changes,
    // so the next edit must target the fresh element.
    await waitFor(() => expect(getInput().value).toBe("Backlog1"));
    const second = getInput();
    await userEvent.type(second, "2");
    fireEvent.blur(second);

    await waitFor(() => expect(titles).toEqual(["Backlog1", "Backlog12"]));
  });

  it("shows a retryable error when a save fails", async () => {
    vi.mocked(api.saveBoard)
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce(4);

    await renderBoard();
    const input = within(getFirstColumn()).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "Renamed");
    fireEvent.blur(input);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/save failed/i);
    expect(api.saveBoard).toHaveBeenCalledTimes(1);

    await userEvent.click(within(alert).getByRole("button", { name: /retry/i }));
    await waitFor(() => expect(api.saveBoard).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.queryByText(/save failed/i)).not.toBeInTheDocument()
    );
  });

  it("reloads the board when someone else saved first", async () => {
    vi.mocked(api.saveBoard).mockRejectedValueOnce(new ApiError(409, "Changed"));
    await renderBoard();
    const theirs: BoardDetail = {
      ...sampleDetail,
      version: 8,
      board: {
        ...sampleBoard,
        columns: sampleBoard.columns.map((column, index) =>
          index === 0 ? { ...column, title: "Their title" } : column
        ),
      },
    };
    vi.mocked(api.getBoard).mockResolvedValue(theirs);

    const input = within(getFirstColumn()).getByLabelText("Column title");
    await userEvent.type(input, " mine");
    fireEvent.blur(input);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Someone else changed this board/
    );
    await waitFor(() => expect(columnTitles()[0]).toBe("Their title"));

    // The next change is saved from the reloaded version.
    await addCard(getFirstColumn(), "After reload");
    await waitFor(() => expect(api.saveBoard).toHaveBeenCalledTimes(2));
    expect(vi.mocked(api.saveBoard).mock.lastCall![2]).toBe(8);
  });

  it("toggles the AI sidebar with the '/' shortcut", async () => {
    await renderBoard();
    const sidebar = screen.getByRole("complementary", { name: /ai assistant/i });
    expect(sidebar).toHaveClass("hidden");

    await userEvent.keyboard("/");
    expect(sidebar).not.toHaveClass("hidden");

    await userEvent.keyboard("{Escape}");
    expect(sidebar).toHaveClass("hidden");
  });

  it("ignores the '/' shortcut while the user is typing", async () => {
    await renderBoard();
    const sidebar = screen.getByRole("complementary", { name: /ai assistant/i });
    const columnTitle = within(getFirstColumn()).getByLabelText("Column title");
    columnTitle.focus();
    await userEvent.keyboard("/");

    expect(sidebar).toHaveClass("hidden");
    expect(columnTitle).toHaveValue("Backlog/");
  });

  it("shows an error screen when the board cannot be loaded", async () => {
    vi.mocked(api.getBoard).mockRejectedValueOnce(new Error("offline"));
    render(<KanbanBoard boardId={7} profile={sampleProfile} />);

    const retry = await screen.findByRole("button", { name: /try again/i });
    expect(screen.getByText(/could not load your board/i)).toBeInTheDocument();

    vi.mocked(api.getBoard).mockResolvedValueOnce(sampleDetail);
    await userEvent.click(retry);

    await screen.findByRole("heading", { name: "Roadmap" });
    expect(screen.queryByText(/could not load your board/i)).not.toBeInTheDocument();
  });

  it("explains when the board does not exist or is not shared", async () => {
    vi.mocked(api.getBoard).mockRejectedValueOnce(new ApiError(404, "Board not found"));
    render(<KanbanBoard boardId={99} profile={sampleProfile} />);

    expect(await screen.findByRole("heading", { name: "Board not found" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Back to your boards" }));
    expect(window.location.hash).toBe("#/boards");
  });

  it("shows a board updated by the AI without saving it again", async () => {
    const updated: BoardData = {
      ...sampleBoard,
      columns: sampleBoard.columns.map((column, index) =>
        index === 4 ? { ...column, cardIds: ["card-ai"] } : column
      ),
      cards: {
        ...sampleBoard.cards,
        "card-ai": card("card-ai", "Made by AI", { details: "From chat" }),
      },
    };
    vi.mocked(api.sendChat).mockResolvedValue({
      reply: "Added it.",
      board: updated,
      version: 4,
    });
    await renderBoard();

    await userEvent.type(screen.getByLabelText("Message"), "Add a card to Done");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    const done = screen.getByTestId("column-col-done");
    expect(await within(done).findByText("Made by AI")).toBeInTheDocument();
    expect(screen.getByText("Added it.")).toBeInTheDocument();
    expect(api.sendChat).toHaveBeenCalledWith(7, [
      { role: "user", content: "Add a card to Done" },
    ]);
    expect(api.saveBoard).not.toHaveBeenCalled();

    // What the assistant did can be undone, saving from the version it produced.
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.queryByText("Made by AI")).not.toBeInTheDocument();
    await waitFor(() => expect(api.saveBoard).toHaveBeenCalledTimes(1));
    expect(vi.mocked(api.saveBoard).mock.lastCall![2]).toBe(4);
  });

  it("shares the board with another user", async () => {
    vi.mocked(api.setMember).mockResolvedValue();
    await renderBoard();

    await userEvent.click(screen.getByRole("button", { name: /^Share/ }));
    const dialog = screen.getByRole("dialog", { name: "Share this board" });
    const people = within(dialog).getByRole("list", { name: "People on this board" });
    expect(people).toHaveTextContent("Gus (you)");
    expect(people).toHaveTextContent("Alice Martin");

    vi.mocked(api.getBoard).mockResolvedValue({
      ...sampleDetail,
      members: [
        ...sampleDetail.members,
        { username: "bob", displayName: "Bob", role: "viewer" },
      ],
    });
    await userEvent.type(within(dialog).getByLabelText("Username to invite"), "Bob");
    await userEvent.selectOptions(
      within(dialog).getByLabelText("Role of the invited person"),
      "Can view"
    );
    await userEvent.click(within(dialog).getByRole("button", { name: "Invite" }));

    expect(api.setMember).toHaveBeenCalledWith(7, "bob", "viewer");
    expect(await within(dialog).findByText("Bob")).toBeInTheDocument();
  });

  it("shows why an invitation failed", async () => {
    vi.mocked(api.setMember).mockRejectedValue(
      new ApiError(404, "There is no user with this username")
    );
    await renderBoard();

    await userEvent.click(screen.getByRole("button", { name: /^Share/ }));
    await userEvent.type(screen.getByLabelText("Username to invite"), "ghost");
    await userEvent.click(screen.getByRole("button", { name: "Invite" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "There is no user with this username"
    );
  });

  it("lets a member leave a shared board", async () => {
    vi.mocked(api.removeMember).mockResolvedValue();
    await renderBoard({ ...sampleDetail, role: "editor" });

    await userEvent.click(screen.getByRole("button", { name: /^Share/ }));
    expect(screen.queryByRole("button", { name: "Invite" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Leave this board" }));

    expect(api.removeMember).toHaveBeenCalledWith(7, "user");
    await waitFor(() => expect(window.location.hash).toBe("#/boards"));
  });

  it("shows the board's activity", async () => {
    vi.mocked(api.listActivity).mockResolvedValue([
      {
        actor: "Alice Martin",
        message: 'Moved "Ship it" from "Review" to "Done"',
        createdAt: "2026-12-14T10:00:00+00:00",
      },
    ]);
    await renderBoard();

    await userEvent.click(screen.getByRole("button", { name: "Activity" }));
    const dialog = screen.getByRole("dialog", { name: "Activity" });
    expect(await within(dialog).findByText(/Moved "Ship it"/)).toBeInTheDocument();
    expect(dialog).toHaveTextContent("Alice Martin");
    expect(api.listActivity).toHaveBeenCalledWith(7);
  });
});
