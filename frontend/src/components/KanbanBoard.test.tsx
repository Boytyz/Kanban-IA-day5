import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/components/KanbanBoard";
import * as api from "@/lib/api";
import type { BoardData } from "@/lib/kanban";
import { sampleBoard } from "@/test/fixtures";

vi.mock("@/lib/api");

const renderBoard = async (onLogout = vi.fn()) => {
  render(<KanbanBoard onLogout={onLogout} />);
  await screen.findByRole("heading", { name: "Kanban Studio" });
};

const getFirstColumn = () => screen.getAllByTestId(/column-/i)[0];

const lastSavedBoard = async (): Promise<BoardData> => {
  await waitFor(() => expect(api.saveBoard).toHaveBeenCalled());
  return vi.mocked(api.saveBoard).mock.lastCall![0];
};

const addCard = async (column: HTMLElement, title: string, details: string) => {
  await userEvent.click(within(column).getByRole("button", { name: /add a card/i }));
  await userEvent.type(within(column).getByPlaceholderText(/card title/i), title);
  await userEvent.type(within(column).getByPlaceholderText(/details/i), details);
  await userEvent.click(within(column).getByRole("button", { name: /add card/i }));
};

describe("KanbanBoard", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(api.getBoard).mockResolvedValue(sampleBoard);
    vi.mocked(api.saveBoard).mockResolvedValue();
  });

  it("renders the board loaded from the server", async () => {
    await renderBoard();
    expect(screen.getAllByTestId(/column-/i)).toHaveLength(5);
    expect(screen.getByText("Align roadmap themes")).toBeInTheDocument();
  });

  it("does not save a board that was just loaded", async () => {
    await renderBoard();
    expect(api.saveBoard).not.toHaveBeenCalled();
  });

  it("renames a column and saves it", async () => {
    await renderBoard();
    const input = within(getFirstColumn()).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "New Name");

    expect(input).toHaveValue("New Name");
    await waitFor(async () =>
      expect((await lastSavedBoard()).columns[0].title).toBe("New Name")
    );
  });

  it("adds a card and saves it", async () => {
    await renderBoard();
    const column = getFirstColumn();
    await addCard(column, "New card", "Notes");

    expect(within(column).getByText("New card")).toBeInTheDocument();
    const saved = await lastSavedBoard();
    const newId = saved.columns[0].cardIds.at(-1)!;
    expect(saved.columns[0].cardIds).toHaveLength(3);
    expect(saved.cards[newId]).toEqual({
      id: newId,
      title: "New card",
      details: "Notes",
    });
  });

  it("edits a card and saves it", async () => {
    await renderBoard();
    await userEvent.click(
      screen.getByRole("button", { name: "Edit Align roadmap themes" })
    );
    const title = screen.getByLabelText("Card title");
    const details = screen.getByLabelText("Card details");
    expect(title).toHaveValue("Align roadmap themes");
    await userEvent.clear(title);
    await userEvent.type(title, "Updated title");
    await userEvent.clear(details);
    await userEvent.type(details, "Updated details");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByText("Updated title")).toBeInTheDocument();
    expect(screen.queryByText("Align roadmap themes")).not.toBeInTheDocument();
    expect((await lastSavedBoard()).cards["card-1"]).toEqual({
      id: "card-1",
      title: "Updated title",
      details: "Updated details",
    });
  });

  it("cancels an edit without changing the card", async () => {
    await renderBoard();
    await userEvent.click(
      screen.getByRole("button", { name: "Edit Align roadmap themes" })
    );
    await userEvent.type(screen.getByLabelText("Card title"), " extra");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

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

  it("saves changes in the order they were made", async () => {
    const titles: string[] = [];
    vi.mocked(api.saveBoard).mockImplementation(async (board) => {
      // Earlier saves are slower, so unordered saves would finish out of order.
      await new Promise((resolve) => setTimeout(resolve, 30 - titles.length * 10));
      titles.push(board.columns[0].title);
    });
    await renderBoard();
    const input = within(getFirstColumn()).getByLabelText("Column title");
    await userEvent.type(input, "12");

    await waitFor(() => expect(titles).toEqual(["Backlog1", "Backlog12"]));
  });

  it("calls onLogout", async () => {
    const onLogout = vi.fn();
    await renderBoard(onLogout);
    await userEvent.click(screen.getByRole("button", { name: "Log out" }));
    expect(onLogout).toHaveBeenCalled();
  });

  it("shows a board updated by the AI without saving it again", async () => {
    const updated: BoardData = {
      ...sampleBoard,
      columns: sampleBoard.columns.map((column, index) =>
        index === 4 ? { ...column, cardIds: ["card-ai"] } : column
      ),
      cards: {
        ...sampleBoard.cards,
        "card-ai": { id: "card-ai", title: "Made by AI", details: "From chat" },
      },
    };
    vi.mocked(api.sendChat).mockResolvedValue({ reply: "Added it.", board: updated });
    await renderBoard();

    await userEvent.type(screen.getByLabelText("Message"), "Add a card to Done");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    const done = screen.getByTestId("column-col-done");
    expect(await within(done).findByText("Made by AI")).toBeInTheDocument();
    expect(screen.getByText("Added it.")).toBeInTheDocument();
    expect(api.saveBoard).not.toHaveBeenCalled();
  });
});
