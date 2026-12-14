import { useState, type FormEvent } from "react";
import { login, register } from "@/lib/api";
import { ApiError } from "@/lib/api-error";
import { ErrorText, Field, inputClassName } from "@/components/ui";

type AuthFormProps = {
  onSignedIn: () => void;
};

/** Sign in, or create an account: the same screen in two modes. */
export const AuthForm = ({ onSignedIn }: AuthFormProps) => {
  const [creating, setCreating] = useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      if (creating) {
        await register(username, password, displayName);
      } else {
        await login(username, password);
      }
      onSignedIn();
    } catch (caught) {
      const status = caught instanceof ApiError ? caught.status : 0;
      setError(
        status === 401
          ? "Invalid username or password."
          : status === 409
            ? "This username is already taken. Choose another one."
            : "Could not reach the server. Try again."
      );
    } finally {
      setPending(false);
    }
  };

  const switchMode = () => {
    setCreating((value) => !value);
    setError(null);
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-10">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-5 rounded-[32px] border border-[var(--stroke)] bg-white p-8 shadow-[var(--shadow)]"
      >
        <div>
          <div className="h-2 w-10 rounded-full bg-[var(--accent-yellow)]" />
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.3em] text-[var(--gray-text)]">
            Kanban Studio
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-[var(--navy-dark)]">
            {creating ? "Create your account" : "Welcome back"}
          </h1>
          <p className="mt-2 text-sm leading-6 text-[var(--gray-text)]">
            {creating
              ? "Organise your projects on simple boards, alone or with others."
              : "Sign in to see your boards."}
          </p>
        </div>
        <Field
          label="Username"
          hint={
            creating
              ? "3 to 30 letters, digits, dots, dashes or underscores."
              : undefined
          }
        >
          <input
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
            className={inputClassName}
            required
            minLength={creating ? 3 : undefined}
            maxLength={30}
            pattern={creating ? "[A-Za-z0-9_.\\-]+" : undefined}
          />
        </Field>
        {creating && (
          <Field label="Your name" hint="Shown to the people you share boards with.">
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              autoComplete="name"
              className={inputClassName}
              maxLength={80}
            />
          </Field>
        )}
        <Field label="Password" hint={creating ? "At least 8 characters." : undefined}>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={creating ? "new-password" : "current-password"}
            className={inputClassName}
            required
            minLength={creating ? 8 : undefined}
          />
        </Field>
        <ErrorText>{error}</ErrorText>
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-full bg-[var(--secondary-purple)] px-4 py-3 text-xs font-semibold uppercase tracking-wide text-white transition hover:brightness-110 disabled:opacity-50"
        >
          {creating ? "Create account" : "Sign in"}
        </button>
        <p className="text-center text-sm text-[var(--gray-text)]">
          {creating ? "Already have an account?" : "New here?"}{" "}
          <button
            type="button"
            onClick={switchMode}
            className="font-semibold text-[var(--primary-blue)] hover:underline"
          >
            {creating ? "Sign in" : "Create an account"}
          </button>
        </p>
      </form>
    </main>
  );
};
