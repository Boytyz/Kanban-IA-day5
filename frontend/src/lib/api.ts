import type { BoardData } from "@/lib/kanban";

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type ChatResult = {
  reply: string;
  board: BoardData | null;
};

const send = (method: string, path: string, body?: unknown) =>
  fetch(`/api${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

export const getUsername = async (): Promise<string | null> => {
  const response = await fetch("/api/me");
  return response.ok ? (await response.json()).username : null;
};

export const login = async (username: string, password: string) =>
  (await send("POST", "/login", { username, password })).ok;

export const logout = async () => {
  await send("POST", "/logout");
};

export const getBoard = async (): Promise<BoardData> =>
  (await fetch("/api/board")).json();

export const saveBoard = async (board: BoardData) => {
  await send("PUT", "/board", board);
};

export const sendChat = async (messages: ChatMessage[]): Promise<ChatResult> => {
  const response = await send("POST", "/chat", { messages });
  const body = await response.json();
  if (!response.ok) {
    throw new Error(body.detail);
  }
  return body;
};
