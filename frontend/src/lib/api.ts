import { ApiError } from "@/lib/api-error";
import type {
  Activity,
  BoardData,
  BoardDetail,
  BoardSummary,
  Template,
} from "@/lib/kanban";

export type UserRole = "admin" | "member";

export type Profile = {
  username: string;
  displayName: string;
  role: UserRole;
};

export type UserSummary = Profile & {
  createdAt: string;
  boardCount: number;
};

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type ChatResult = {
  reply: string;
  board: BoardData | null;
  version: number;
};

const errorMessage = (body: unknown) => {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") {
    return detail;
  }
  // FastAPI reports invalid input as a list of problems.
  if (Array.isArray(detail)) {
    return detail.map((problem) => problem.msg).join(". ");
  }
  return "The request failed.";
};

const request = async <T = void>(
  method: string,
  path: string,
  body?: unknown
): Promise<T> => {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    throw new ApiError(
      response.status,
      errorMessage(await response.json().catch(() => null))
    );
  }
  return response.status === 204 ? (undefined as T) : response.json();
};

// --- Account ---------------------------------------------------------------

/** The signed-in user, or null when nobody is signed in. */
export const getProfile = async (): Promise<Profile | null> => {
  const response = await fetch("/api/me");
  if (response.status === 401) {
    return null;
  }
  if (!response.ok) {
    throw new ApiError(response.status, "Could not reach the server.");
  }
  return response.json();
};

export const login = (username: string, password: string) =>
  request("POST", "/login", { username, password });

export const register = (username: string, password: string, displayName: string) =>
  request("POST", "/register", {
    username,
    password,
    displayName: displayName.trim() || null,
  });

export const logout = () => request("POST", "/logout");

export const updateProfile = (displayName: string) =>
  request("PATCH", "/me", { displayName });

export const changePassword = (currentPassword: string, newPassword: string) =>
  request("PUT", "/me/password", { currentPassword, newPassword });

export const deleteAccount = () => request("DELETE", "/me");

// --- Administration --------------------------------------------------------

export const listUsers = () => request<UserSummary[]>("GET", "/users");

export const updateUser = (
  username: string,
  change: { role?: UserRole; password?: string }
) => request("PATCH", `/users/${username}`, change);

export const deleteUser = (username: string) =>
  request("DELETE", `/users/${username}`);

// --- Boards ----------------------------------------------------------------

export const listTemplates = () => request<Template[]>("GET", "/templates");

export const listBoards = () => request<BoardSummary[]>("GET", "/boards");

export const createBoard = (name: string, description: string, template: string) =>
  request<BoardDetail>("POST", "/boards", { name, description, template });

export const getBoard = (boardId: number) =>
  request<BoardDetail>("GET", `/boards/${boardId}`);

/** Save the board edited from `version`; resolves to the new version. */
export const saveBoard = async (
  boardId: number,
  board: BoardData,
  version: number
): Promise<number> =>
  (
    await request<{ version: number }>("PUT", `/boards/${boardId}`, {
      board,
      version,
    })
  ).version;

export const updateBoardMeta = (
  boardId: number,
  change: { name?: string; description?: string }
) => request("PATCH", `/boards/${boardId}`, change);

export const deleteBoard = (boardId: number) =>
  request("DELETE", `/boards/${boardId}`);

export const duplicateBoard = (boardId: number) =>
  request<BoardDetail>("POST", `/boards/${boardId}/duplicate`);

export const setMember = (
  boardId: number,
  username: string,
  role: "editor" | "viewer"
) => request("PUT", `/boards/${boardId}/members/${username}`, { role });

export const removeMember = (boardId: number, username: string) =>
  request("DELETE", `/boards/${boardId}/members/${username}`);

export const listActivity = (boardId: number) =>
  request<Activity[]>("GET", `/boards/${boardId}/activity`);

export const sendChat = (boardId: number, messages: ChatMessage[]) =>
  request<ChatResult>("POST", `/boards/${boardId}/chat`, { messages });
