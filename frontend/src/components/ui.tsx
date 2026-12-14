import { useEffect, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { CloseIcon } from "@/components/icons";

export const primaryButton =
  "rounded-full bg-[var(--secondary-purple)] px-4 py-2 text-xs font-semibold uppercase tracking-wide text-white transition hover:brightness-110 disabled:opacity-50";

export const secondaryButton =
  "rounded-full border border-[var(--stroke-strong)] bg-white px-4 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--navy-dark)] transition hover:border-[var(--primary-blue)] disabled:opacity-50";

export const dangerButton =
  "rounded-full border border-[var(--danger)] bg-white px-4 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--danger)] transition hover:bg-[var(--danger)] hover:text-white disabled:opacity-50";

export const iconButton =
  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-transparent text-[var(--gray-text)] transition hover:border-[var(--stroke-strong)] hover:text-[var(--navy-dark)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary-blue)]";

export const inputClassName =
  "w-full rounded-xl border border-[var(--stroke-strong)] bg-white px-3 py-2 text-sm text-[var(--navy-dark)] outline-none transition focus:border-[var(--primary-blue)]";

export const labelClassName =
  "block text-xs font-semibold uppercase tracking-[0.15em] text-[var(--gray-text)]";

type FieldProps = {
  label: string;
  hint?: string;
  children: ReactNode;
};

/** A form control under its label, with an optional line of help. */
export const Field = ({ label, hint, children }: FieldProps) => (
  <div>
    <label className={labelClassName}>
      {label}
      <div className="mt-2 font-normal normal-case tracking-normal">{children}</div>
    </label>
    {hint && <p className="mt-1 text-xs text-[var(--gray-text)]">{hint}</p>}
  </div>
);

export const ErrorText = ({ children }: { children: ReactNode }) =>
  children ? (
    <p role="alert" className="text-sm font-medium text-[var(--danger)]">
      {children}
    </p>
  ) : null;

type DialogProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
};

/** A modal window. Escape or a click outside closes it. */
export const Dialog = ({ title, onClose, children, wide }: DialogProps) => {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-30 flex items-start justify-center overflow-y-auto bg-[var(--overlay)] p-4 sm:p-10"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={clsx(
          "w-full rounded-3xl bg-white p-6 shadow-[var(--shadow)]",
          wide ? "max-w-2xl" : "max-w-md"
        )}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="font-display text-xl font-semibold text-[var(--navy-dark)]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className={iconButton}
          >
            <CloseIcon aria-hidden className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

type ConfirmDialogProps = {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
};

/** Asks before something that cannot be undone. */
export const ConfirmDialog = ({
  title,
  message,
  confirmLabel,
  onConfirm,
  onClose,
}: ConfirmDialogProps) => (
  <Dialog title={title} onClose={onClose}>
    <p className="text-sm leading-6 text-[var(--navy-dark)]">{message}</p>
    <div className="mt-6 flex justify-end gap-2">
      <button type="button" onClick={onClose} className={secondaryButton}>
        Cancel
      </button>
      <button type="button" onClick={onConfirm} className={dangerButton}>
        {confirmLabel}
      </button>
    </div>
  </Dialog>
);

type MenuProps = {
  label: string;
  button: ReactNode;
  buttonClassName?: string;
  children: ReactNode;
};

/** A button that opens a small list of actions. */
export const Menu = ({ label, button, buttonClassName, children }: MenuProps) => {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!container.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, [open]);

  return (
    <div ref={container} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={buttonClassName ?? iconButton}
      >
        {button}
      </button>
      {open && (
        <div
          role="menu"
          onClick={() => setOpen(false)}
          className="absolute right-0 z-10 mt-1 min-w-[190px] rounded-2xl border border-[var(--stroke)] bg-white p-1.5 shadow-[var(--shadow)]"
        >
          {children}
        </div>
      )}
    </div>
  );
};

type MenuItemProps = {
  onClick: () => void;
  children: ReactNode;
  danger?: boolean;
  disabled?: boolean;
};

export const MenuItem = ({ onClick, children, danger, disabled }: MenuItemProps) => (
  <button
    type="button"
    role="menuitem"
    onClick={onClick}
    disabled={disabled}
    className={clsx(
      "block w-full rounded-xl px-3 py-2 text-left text-sm font-medium transition hover:bg-[var(--surface)] disabled:opacity-40",
      danger ? "text-[var(--danger)]" : "text-[var(--navy-dark)]"
    )}
  >
    {children}
  </button>
);

/** A person shown as their initial in a circle. */
export const Avatar = ({ name }: { name: string }) => (
  <span
    title={name}
    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--navy-dark)] text-[11px] font-semibold uppercase text-white"
  >
    {name.charAt(0)}
  </span>
);
