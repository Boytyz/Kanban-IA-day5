import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BoardsPage } from "@/components/BoardsPage";
import * as api from "@/lib/api";
import { sampleDetail, sampleSummaries, sampleTemplates } from "@/test/fixtures";

vi.mock("@/lib/api");

const renderPage = async () => {
  render(<BoardsPage />);
  await screen.findByRole("heading", { name: "Your boards" });
};

const openMenu = async (boardName: string) =>
  userEvent.click(screen.getByRole("button", { name: `Actions for ${boardName}` }));

describe("BoardsPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.location.hash = "";
    vi.mocked(api.listBoards).mockResolvedValue(sampleSummaries);
    vi.mocked(api.listTemplates).mockResolvedValue(sampleTemplates);
  });

  it("lists the boards with their progress", async () => {
    await renderPage();

    const roadmap = screen.getByTestId("board-7");
    expect(within(roadmap).getByRole("link", { name: "Roadmap" })).toHaveAttribute(
      "href",
      "#/boards/7"
    );
    expect(roadmap).toHaveTextContent("What we build next.");
    expect(roadmap).toHaveTextContent("5 columns, 4 cards");
    expect(roadmap).toHaveTextContent("25% done");
  });

  it("says who shared a board and what the user may do", async () => {
    await renderPage();
    const shared = screen.getByTestId("board-9");
    expect(shared).toHaveTextContent("Shared by Alice Martin - you can view");

    // Only the owner can rename or delete.
    await openMenu("Team chores");
    expect(screen.getByRole("menuitem", { name: "Duplicate" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Delete" })).not.toBeInTheDocument();
  });

  it("invites to create a first board when there is none", async () => {
    vi.mocked(api.listBoards).mockResolvedValue([]);
    await renderPage();
    expect(screen.getByText(/You have no board yet/)).toBeInTheDocument();
  });

  it("creates a board from a template and opens it", async () => {
    vi.mocked(api.createBoard).mockResolvedValue({ ...sampleDetail, id: 12 });
    await renderPage();

    await userEvent.click(screen.getByRole("button", { name: "New board" }));
    const dialog = screen.getByRole("dialog", { name: "New board" });
    await userEvent.type(within(dialog).getByLabelText("Board name"), "Holidays");
    await userEvent.type(within(dialog).getByLabelText(/Description/), "Summer trip");
    await userEvent.click(await within(dialog).findByRole("radio", { name: /Project/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Create board" }));

    expect(api.createBoard).toHaveBeenCalledWith("Holidays", "Summer trip", "project");
    await waitFor(() => expect(window.location.hash).toBe("#/boards/12"));
  });

  it("renames and describes a board", async () => {
    vi.mocked(api.updateBoardMeta).mockResolvedValue();
    await renderPage();

    await openMenu("Roadmap");
    await userEvent.click(screen.getByRole("menuitem", { name: "Rename or describe" }));
    const name = screen.getByLabelText("Board name");
    expect(name).toHaveValue("Roadmap");
    await userEvent.clear(name);
    await userEvent.type(name, "Roadmap 2027");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(api.updateBoardMeta).toHaveBeenCalledWith(7, {
      name: "Roadmap 2027",
      description: "What we build next.",
    });
    await waitFor(() => expect(api.listBoards).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("duplicates a board", async () => {
    vi.mocked(api.duplicateBoard).mockResolvedValue(sampleDetail);
    await renderPage();

    await openMenu("Roadmap");
    await userEvent.click(screen.getByRole("menuitem", { name: "Duplicate" }));

    expect(api.duplicateBoard).toHaveBeenCalledWith(7);
    await waitFor(() => expect(api.listBoards).toHaveBeenCalledTimes(2));
  });

  it("deletes a board only after confirmation", async () => {
    vi.mocked(api.deleteBoard).mockResolvedValue();
    await renderPage();

    await openMenu("Roadmap");
    await userEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    const dialog = screen.getByRole("dialog", { name: "Delete this board?" });
    expect(dialog).toHaveTextContent('"Roadmap" and its 4 cards will be deleted');

    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(api.deleteBoard).not.toHaveBeenCalled();

    await openMenu("Roadmap");
    await userEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete board" }));
    expect(api.deleteBoard).toHaveBeenCalledWith(7);
    await waitFor(() => expect(api.listBoards).toHaveBeenCalledTimes(2));
  });

  it("shows an error screen when the boards cannot be loaded", async () => {
    vi.mocked(api.listBoards).mockRejectedValueOnce(new Error("offline"));
    render(<BoardsPage />);

    await userEvent.click(await screen.findByRole("button", { name: /try again/i }));
    expect(await screen.findByRole("heading", { name: "Your boards" })).toBeInTheDocument();
  });
});
