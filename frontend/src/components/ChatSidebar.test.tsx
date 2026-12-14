import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChatSidebar } from "@/components/ChatSidebar";
import * as api from "@/lib/api";
import { sampleBoard } from "@/test/fixtures";

vi.mock("@/lib/api");

const renderSidebar = (onBoardUpdate = vi.fn(), onClose = vi.fn()) =>
  render(
    <ChatSidebar boardId={7} open onClose={onClose} onBoardUpdate={onBoardUpdate} />
  );

const sendMessage = async (text: string) => {
  await userEvent.type(screen.getByLabelText("Message"), text);
  await userEvent.click(screen.getByRole("button", { name: "Send" }));
};

describe("ChatSidebar", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("shows the user's message and the reply", async () => {
    vi.mocked(api.sendChat).mockResolvedValue({ reply: "Three cards.", board: null, version: 3 });
    const onBoardUpdate = vi.fn();
    renderSidebar(onBoardUpdate);

    await sendMessage("How many cards?");

    expect(screen.getByTestId("chat-user")).toHaveTextContent("How many cards?");
    expect(await screen.findByTestId("chat-assistant")).toHaveTextContent("Three cards.");
    expect(screen.getByLabelText("Message")).toHaveValue("");
    expect(onBoardUpdate).not.toHaveBeenCalled();
  });

  it("passes a board update to the parent", async () => {
    vi.mocked(api.sendChat).mockResolvedValue({
      reply: "Done.",
      board: sampleBoard,
      version: 4,
    });
    const onBoardUpdate = vi.fn();
    renderSidebar(onBoardUpdate);

    await sendMessage("Move a card");

    await screen.findByText("Done.");
    expect(onBoardUpdate).toHaveBeenCalledWith(sampleBoard, 4);
  });

  it("sends the whole conversation each time", async () => {
    vi.mocked(api.sendChat)
      .mockResolvedValueOnce({ reply: "First answer", board: null, version: 3 })
      .mockResolvedValueOnce({ reply: "Second answer", board: null, version: 3 });
    renderSidebar();

    await sendMessage("First question");
    await screen.findByText("First answer");
    await sendMessage("Second question");
    await screen.findByText("Second answer");

    expect(api.sendChat).toHaveBeenLastCalledWith(7, [
      { role: "user", content: "First question" },
      { role: "assistant", content: "First answer" },
      { role: "user", content: "Second question" },
    ]);
  });

  it("sends on Enter and keeps a new line on Shift+Enter", async () => {
    vi.mocked(api.sendChat).mockResolvedValue({ reply: "Ok", board: null, version: 3 });
    renderSidebar();

    await userEvent.type(
      screen.getByLabelText("Message"),
      "Line one{Shift>}{Enter}{/Shift}Line two{Enter}"
    );

    await screen.findByText("Ok");
    expect(api.sendChat).toHaveBeenCalledWith(7, [
      { role: "user", content: "Line one\nLine two" },
    ]);
  });

  it("does not send an empty message", async () => {
    renderSidebar();
    await userEvent.type(screen.getByLabelText("Message"), "   ");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(api.sendChat).not.toHaveBeenCalled();
  });

  it("shows an error from the server", async () => {
    vi.mocked(api.sendChat).mockRejectedValue(new Error("OPENROUTER_API_KEY is not set"));
    renderSidebar();

    await sendMessage("Hello");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "OPENROUTER_API_KEY is not set"
    );
  });

  it("shows a pending state while waiting", async () => {
    let resolve!: (value: api.ChatResult) => void;
    vi.mocked(api.sendChat).mockReturnValue(
      new Promise((done) => {
        resolve = done;
      })
    );
    renderSidebar();

    await sendMessage("Hello");
    expect(screen.getByText("Thinking...")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();

    resolve({ reply: "Hi", board: null, version: 3 });
    await screen.findByText("Hi");
    expect(screen.queryByText("Thinking...")).not.toBeInTheDocument();
  });

  it("calls onClose", async () => {
    const onClose = vi.fn();
    renderSidebar(vi.fn(), onClose);
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
  });
});
