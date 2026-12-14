import { useSyncExternalStore } from "react";

/**
 * The page shown, kept in the URL hash (`#/boards/3`) so the app stays a single
 * static file while reload, bookmarks and the back button still work.
 */
export type Route =
  | { page: "boards" }
  | { page: "board"; boardId: number }
  | { page: "account" }
  | { page: "users" };

export const parseRoute = (hash: string): Route => {
  const [first, second] = hash.replace(/^#\/?/, "").split("/");
  if (first === "boards" && /^\d+$/.test(second ?? "")) {
    return { page: "board", boardId: Number(second) };
  }
  if (first === "account" || first === "users") {
    return { page: first };
  }
  return { page: "boards" };
};

export const routeHref = (route: Route) =>
  route.page === "board" ? `#/boards/${route.boardId}` : `#/${route.page}`;

export const navigate = (route: Route) => {
  window.location.hash = routeHref(route);
};

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

export const useRoute = (): Route =>
  parseRoute(
    useSyncExternalStore(
      subscribe,
      () => window.location.hash,
      () => ""
    )
  );
