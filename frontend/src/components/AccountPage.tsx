import { useState, type FormEvent, type ReactNode } from "react";
import {
  ConfirmDialog,
  ErrorText,
  Field,
  dangerButton,
  inputClassName,
  primaryButton,
} from "@/components/ui";
import {
  changePassword,
  deleteAccount,
  updateProfile,
  type Profile,
} from "@/lib/api";
import type { ApiError } from "@/lib/api-error";

type AccountPageProps = {
  profile: Profile;
  /** Called after the display name changed. */
  onProfileChange: () => void;
  /** Called after the account was deleted. */
  onDeleted: () => void;
};

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="rounded-3xl border border-[var(--stroke)] bg-white p-6 shadow-[var(--shadow)]">
    <h2 className="font-display text-lg font-semibold text-[var(--navy-dark)]">
      {title}
    </h2>
    <div className="mt-4 space-y-4">{children}</div>
  </section>
);

const Done = ({ children }: { children: ReactNode }) =>
  children ? (
    <p role="status" className="text-sm font-medium text-[var(--success)]">
      {children}
    </p>
  ) : null;

/** The signed-in user's own settings. */
export const AccountPage = ({ profile, onProfileChange, onDeleted }: AccountPageProps) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [nameSaved, setNameSaved] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleName = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await updateProfile(displayName.trim());
    setNameSaved(true);
    onProfileChange();
  };

  const handlePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordSaved(false);
    setPasswordError(null);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setPasswordSaved(true);
    } catch (caught) {
      setPasswordError((caught as ApiError).message);
    }
  };

  const handleDelete = async () => {
    setConfirmingDelete(false);
    try {
      await deleteAccount();
      onDeleted();
    } catch (caught) {
      setDeleteError((caught as ApiError).message);
    }
  };

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-6 pb-16 pt-10">
      <div>
        <h1 className="font-display text-3xl font-semibold text-[var(--navy-dark)]">
          Your account
        </h1>
        <p className="mt-2 text-sm text-[var(--gray-text)]">
          Signed in as <strong>{profile.username}</strong>
          {profile.role === "admin" && " (administrator)"}.
        </p>
      </div>

      <Section title="Your name">
        <form onSubmit={handleName} className="space-y-4">
          <Field label="Name" hint="Shown on the boards you share and the cards you are in charge of.">
            <input
              value={displayName}
              onChange={(event) => {
                setDisplayName(event.target.value);
                setNameSaved(false);
              }}
              className={inputClassName}
              maxLength={80}
              required
            />
          </Field>
          <Done>{nameSaved && "Your name was saved."}</Done>
          <button type="submit" className={primaryButton}>
            Save name
          </button>
        </form>
      </Section>

      <Section title="Password">
        <form onSubmit={handlePassword} className="space-y-4">
          <Field label="Current password">
            <input
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              className={inputClassName}
              required
            />
          </Field>
          <Field label="New password" hint="At least 8 characters.">
            <input
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
              className={inputClassName}
              minLength={8}
              required
            />
          </Field>
          <ErrorText>{passwordError}</ErrorText>
          <Done>
            {passwordSaved &&
              "Your password was changed. Other devices were signed out."}
          </Done>
          <button type="submit" className={primaryButton}>
            Change password
          </button>
        </form>
      </Section>

      <Section title="Delete account">
        <p className="text-sm leading-6 text-[var(--gray-text)]">
          Deletes your account and every board you own, for everyone they are
          shared with. This cannot be undone.
        </p>
        <ErrorText>{deleteError}</ErrorText>
        <button
          type="button"
          onClick={() => setConfirmingDelete(true)}
          className={dangerButton}
        >
          Delete my account
        </button>
      </Section>

      {confirmingDelete && (
        <ConfirmDialog
          title="Delete your account?"
          message="Your account and all the boards you own will be deleted. This cannot be undone."
          confirmLabel="Delete account"
          onClose={() => setConfirmingDelete(false)}
          onConfirm={handleDelete}
        />
      )}
    </main>
  );
};
