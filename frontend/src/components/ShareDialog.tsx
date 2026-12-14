import { useState, type FormEvent } from "react";
import {
  Avatar,
  Dialog,
  ErrorText,
  dangerButton,
  inputClassName,
  primaryButton,
  secondaryButton,
} from "@/components/ui";
import { removeMember, setMember } from "@/lib/api";
import type { ApiError } from "@/lib/api-error";
import type { BoardRole, Member } from "@/lib/kanban";

type MemberRole = "editor" | "viewer";

const roleNames: Record<BoardRole, string> = {
  owner: "Owner",
  editor: "Can edit",
  viewer: "Can view",
};

type ShareDialogProps = {
  boardId: number;
  members: Member[];
  /** The signed-in user's username and role on this board. */
  username: string;
  role: BoardRole;
  /** Called after the list of members changed. */
  onChange: () => void;
  /** Called after the signed-in user left the board. */
  onLeft: () => void;
  onClose: () => void;
};

/** Who can see the board. The owner invites people and sets what they may do. */
export const ShareDialog = ({
  boardId,
  members,
  username,
  role,
  onChange,
  onLeft,
  onClose,
}: ShareDialogProps) => {
  const [invitee, setInvitee] = useState("");
  const [inviteeRole, setInviteeRole] = useState<MemberRole>("editor");
  const [error, setError] = useState<string | null>(null);
  const isOwner = role === "owner";

  const run = async (action: () => Promise<void>, after: () => void) => {
    setError(null);
    try {
      await action();
      after();
    } catch (caught) {
      setError((caught as ApiError).message);
    }
  };

  const handleInvite = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    run(
      () => setMember(boardId, invitee.trim().toLowerCase(), inviteeRole),
      () => {
        setInvitee("");
        onChange();
      }
    );
  };

  return (
    <Dialog title="Share this board" onClose={onClose}>
      <ul aria-label="People on this board" className="space-y-2">
        {members.map((member) => (
          <li key={member.username} className="flex items-center gap-3">
            <Avatar name={member.displayName} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-[var(--navy-dark)]">
                {member.displayName}
                {member.username === username && " (you)"}
              </span>
              <span className="block text-xs text-[var(--gray-text)]">
                {member.username}
              </span>
            </span>
            {isOwner && member.role !== "owner" ? (
              <>
                <select
                  value={member.role}
                  aria-label={`Role of ${member.displayName}`}
                  onChange={(event) =>
                    run(
                      () =>
                        setMember(
                          boardId,
                          member.username,
                          event.target.value as MemberRole
                        ),
                      onChange
                    )
                  }
                  className="rounded-xl border border-[var(--stroke-strong)] bg-white px-2 py-1 text-xs font-semibold text-[var(--navy-dark)]"
                >
                  <option value="editor">Can edit</option>
                  <option value="viewer">Can view</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    run(() => removeMember(boardId, member.username), onChange)
                  }
                  aria-label={`Remove ${member.displayName}`}
                  className="text-xs font-semibold text-[var(--danger)] hover:underline"
                >
                  Remove
                </button>
              </>
            ) : (
              <span className="text-xs font-semibold text-[var(--gray-text)]">
                {roleNames[member.role]}
              </span>
            )}
          </li>
        ))}
      </ul>

      {isOwner ? (
        <form
          onSubmit={handleInvite}
          className="mt-6 space-y-3 border-t border-[var(--stroke)] pt-5"
        >
          <p className="text-sm leading-6 text-[var(--gray-text)]">
            Invite someone who has an account, by their username. People who can
            edit change cards and columns; people who can view only read.
          </p>
          <div className="flex gap-2">
            <input
              value={invitee}
              onChange={(event) => setInvitee(event.target.value)}
              placeholder="Username"
              aria-label="Username to invite"
              className={inputClassName}
              required
            />
            <select
              value={inviteeRole}
              aria-label="Role of the invited person"
              onChange={(event) => setInviteeRole(event.target.value as MemberRole)}
              className="rounded-xl border border-[var(--stroke-strong)] bg-white px-2 text-sm text-[var(--navy-dark)]"
            >
              <option value="editor">Can edit</option>
              <option value="viewer">Can view</option>
            </select>
          </div>
          <ErrorText>{error}</ErrorText>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className={secondaryButton}>
              Done
            </button>
            <button type="submit" className={primaryButton}>
              Invite
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-6 flex items-center justify-between gap-2 border-t border-[var(--stroke)] pt-5">
          <ErrorText>{error}</ErrorText>
          <button
            type="button"
            onClick={() => run(() => removeMember(boardId, username), onLeft)}
            className={dangerButton}
          >
            Leave this board
          </button>
        </div>
      )}
    </Dialog>
  );
};
