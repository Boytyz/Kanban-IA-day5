import { useState, type FormEvent } from "react";
import clsx from "clsx";
import { sendChat, type ChatMessage } from "@/lib/api";
import type { BoardData } from "@/lib/kanban";

type ChatSidebarProps = {
  boardId: number;
  open: boolean;
  onClose: () => void;
  /** Called with the board the assistant changed, and its new version. */
  onBoardUpdate: (board: BoardData, version: number) => void;
};

export const ChatSidebar = ({
  boardId,
  open,
  onClose,
  onBoardUpdate,
}: ChatSidebarProps) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const content = input.trim();
    if (!content || pending) {
      return;
    }
    const history: ChatMessage[] = [...messages, { role: "user", content }];
    setMessages(history);
    setInput("");
    setError(null);
    setPending(true);
    try {
      const result = await sendChat(boardId, history);
      setMessages([...history, { role: "assistant", content: result.reply }]);
      if (result.board) {
        onBoardUpdate(result.board, result.version);
      }
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setPending(false);
    }
  };

  return (
    <aside
      aria-label="AI assistant"
      className={clsx(
        "fixed right-0 top-0 z-20 flex h-screen w-full max-w-[380px] flex-col border-l border-[var(--stroke)] bg-white shadow-[var(--shadow)]",
        !open && "hidden"
      )}
    >
      <header className="flex items-start justify-between gap-3 border-b border-[var(--stroke)] px-6 py-5">
        <div>
          <div className="h-2 w-10 rounded-full bg-[var(--accent-yellow)]" />
          <h2 className="mt-3 font-display text-xl font-semibold text-[var(--navy-dark)]">
            Board Assistant
          </h2>
          <p className="mt-1 text-xs text-[var(--gray-text)]">
            Ask about this board, or have cards and columns created, edited
            and moved for you.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full border border-[var(--stroke)] px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--gray-text)] transition hover:text-[var(--navy-dark)]"
        >
          Close
        </button>
      </header>

      {/* column-reverse keeps the view pinned to the latest message */}
      <div className="flex flex-1 flex-col-reverse overflow-y-auto px-6 py-5">
        <div className="flex flex-col gap-3">
          {messages.length === 0 && (
            <p className="rounded-2xl border border-dashed border-[var(--stroke)] px-4 py-6 text-center text-sm leading-6 text-[var(--gray-text)]">
              Ask a question about this board, or say what to change. For
              example: &ldquo;Add an urgent card to book the venue, due
              Friday&rdquo; or &ldquo;Move everything in Review to Done&rdquo;.
            </p>
          )}
          {messages.map((message, index) => (
            <p
              key={index}
              data-testid={`chat-${message.role}`}
              className={clsx(
                "max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6",
                message.role === "user"
                  ? "self-end bg-[var(--primary-blue)] text-white"
                  : "self-start bg-[var(--surface)] text-[var(--navy-dark)]"
              )}
            >
              {message.content}
            </p>
          ))}
          {pending && (
            <p className="self-start text-xs font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]">
              Thinking...
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm font-medium text-red-600">
              {error}
            </p>
          )}
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex items-end gap-2 border-t border-[var(--stroke)] px-6 py-4"
      >
        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder="Message the assistant"
          aria-label="Message"
          rows={2}
          className="flex-1 resize-none rounded-xl border border-[var(--stroke)] bg-white px-3 py-2 text-sm text-[var(--navy-dark)] outline-none transition focus:border-[var(--primary-blue)]"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded-full bg-[var(--secondary-purple)] px-4 py-2 text-xs font-semibold uppercase tracking-wide text-white transition hover:brightness-110 disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </aside>
  );
};
