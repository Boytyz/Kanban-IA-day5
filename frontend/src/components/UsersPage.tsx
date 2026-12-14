import { useEffect, useState, type FormEvent } from "react";
import {
  ConfirmDialog,
  Dialog,
  ErrorText,
  Field,
  inputClassName,
  primaryButton,
  secondaryButton,
} from "@/components/ui";
import {
  deleteUser,
  listUsers,
  updateUser,
  type Profile,
  type UserRole,
  type UserSummary,
} from "@/lib/api";
import type { ApiError } from "@/lib/api-error";

type PasswordDialogProps = {
  user: UserSummary;
  onClose: () => void;
};

const PasswordDialog = ({ user, onClose }: PasswordDialogProps) => {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await updateUser(user.username, { password });
      onClose();
    } catch (caught) {
      setError((caught as ApiError).message);
    }
  };

  return (
    <Dialog title={`New password for ${user.displayName}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <p className="text-sm leading-6 text-[var(--gray-text)]">
          Choose a password and give it to this person. They will be signed out
          everywhere and can change it in their account page.
        </p>
        <Field label="New password" hint="At least 8 characters.">
          <input
            type="text"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={inputClassName}
            minLength={8}
            required
            autoFocus
          />
        </Field>
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryButton}>
            Cancel
          </button>
          <button type="submit" className={primaryButton}>
            Set password
          </button>
        </div>
      </form>
    </Dialog>
  );
};

type Open =
  | { dialog: "password"; user: UserSummary }
  | { dialog: "delete"; user: UserSummary }
  | null;

/** For administrators: everyone who has an account. */
export const UsersPage = ({ profile }: { profile: Profile }) => {
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Open>(null);
  // Incrementing this reloads the list.
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listUsers().then(
      (next) => {
        if (!cancelled) setUsers(next);
      },
      () => {
        if (!cancelled) setError("Could not load the users.");
      }
    );
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const run = async (action: () => Promise<void>) => {
    setError(null);
    setOpen(null);
    try {
      await action();
    } catch (caught) {
      setError((caught as ApiError).message);
    }
    setReloadKey((key) => key + 1);
  };

  return (
    <main className="mx-auto max-w-4xl px-6 pb-16 pt-10">
      <h1 className="font-display text-3xl font-semibold text-[var(--navy-dark)]">
        Users
      </h1>
      <p className="mt-2 max-w-xl text-sm leading-6 text-[var(--gray-text)]">
        Everyone who has an account. Administrators can manage users;
        members only see their own boards and the boards shared with them.
      </p>
      <div className="mt-4">
        <ErrorText>{error}</ErrorText>
      </div>

      <div className="mt-6 overflow-x-auto rounded-3xl border border-[var(--stroke)] bg-white shadow-[var(--shadow)]">
        <table className="w-full text-left text-sm">
          <thead className="text-xs font-semibold uppercase tracking-[0.15em] text-[var(--gray-text)]">
            <tr>
              <th className="px-5 py-4">Name</th>
              <th className="px-5 py-4">Role</th>
              <th className="px-5 py-4">Boards</th>
              <th className="px-5 py-4">Since</th>
              <th className="px-5 py-4" />
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr
                key={user.username}
                data-testid={`user-${user.username}`}
                className="border-t border-[var(--stroke)]"
              >
                <td className="px-5 py-3">
                  <span className="block font-semibold text-[var(--navy-dark)]">
                    {user.displayName}
                    {user.username === profile.username && " (you)"}
                  </span>
                  <span className="block text-xs text-[var(--gray-text)]">
                    {user.username}
                  </span>
                </td>
                <td className="px-5 py-3">
                  <select
                    value={user.role}
                    aria-label={`Role of ${user.displayName}`}
                    onChange={(event) =>
                      run(() =>
                        updateUser(user.username, {
                          role: event.target.value as UserRole,
                        })
                      )
                    }
                    className="rounded-xl border border-[var(--stroke-strong)] bg-white px-2 py-1 text-xs font-semibold text-[var(--navy-dark)]"
                  >
                    <option value="member">Member</option>
                    <option value="admin">Administrator</option>
                  </select>
                </td>
                <td className="px-5 py-3 text-[var(--gray-text)]">{user.boardCount}</td>
                <td className="px-5 py-3 text-[var(--gray-text)]">
                  {new Date(user.createdAt).toLocaleDateString()}
                </td>
                <td className="px-5 py-3 text-right text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setOpen({ dialog: "password", user })}
                    className="text-[var(--primary-blue)] hover:underline"
                  >
                    Reset password
                  </button>
                  {user.username !== profile.username && (
                    <button
                      type="button"
                      onClick={() => setOpen({ dialog: "delete", user })}
                      className="ml-4 text-[var(--danger)] hover:underline"
                    >
                      Delete
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open?.dialog === "password" && (
        <PasswordDialog user={open.user} onClose={() => setOpen(null)} />
      )}
      {open?.dialog === "delete" && (
        <ConfirmDialog
          title={`Delete ${open.user.displayName}?`}
          message={`The account "${open.user.username}" and the ${open.user.boardCount} board${
            open.user.boardCount === 1 ? "" : "s"
          } it owns will be deleted. This cannot be undone.`}
          confirmLabel="Delete user"
          onClose={() => setOpen(null)}
          onConfirm={() => run(() => deleteUser(open.user.username))}
        />
      )}
    </main>
  );
};
