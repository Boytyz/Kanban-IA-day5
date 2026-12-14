import clsx from "clsx";
import { ExitIcon } from "@/components/icons";
import { Avatar, iconButton } from "@/components/ui";
import type { Profile } from "@/lib/api";
import { routeHref, type Route } from "@/lib/route";

type AppHeaderProps = {
  profile: Profile;
  page: Route["page"];
  onLogout: () => void;
};

/** The bar at the top of every page: where you are, and your account. */
export const AppHeader = ({ profile, page, onLogout }: AppHeaderProps) => {
  const links: { label: string; route: Route; active: boolean }[] = [
    {
      label: "Boards",
      route: { page: "boards" },
      active: page === "boards" || page === "board",
    },
    ...(profile.role === "admin"
      ? [{ label: "Users", route: { page: "users" } as Route, active: page === "users" }]
      : []),
  ];

  return (
    <header className="sticky top-0 z-10 border-b border-[var(--stroke)] bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3">
        <a
          href={routeHref({ page: "boards" })}
          className="flex items-center gap-3 font-display text-lg font-semibold text-[var(--navy-dark)]"
        >
          <span className="h-2 w-8 rounded-full bg-[var(--accent-yellow)]" />
          Kanban Studio
        </a>
        <nav aria-label="Main" className="flex items-center gap-1">
          {links.map((link) => (
            <a
              key={link.label}
              href={routeHref(link.route)}
              aria-current={link.active ? "page" : undefined}
              className={clsx(
                "rounded-full px-3 py-1.5 text-sm font-semibold transition",
                link.active
                  ? "bg-[var(--surface)] text-[var(--navy-dark)]"
                  : "text-[var(--gray-text)] hover:text-[var(--navy-dark)]"
              )}
            >
              {link.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <a
            href={routeHref({ page: "account" })}
            title="Your account"
            className={clsx(
              "flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm font-semibold text-[var(--navy-dark)] transition hover:bg-[var(--surface)]",
              page === "account" && "bg-[var(--surface)]"
            )}
          >
            <Avatar name={profile.displayName} />
            <span className="max-w-[160px] truncate">{profile.displayName}</span>
          </a>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Log out"
            title="Log out"
            className={iconButton}
          >
            <ExitIcon aria-hidden className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
