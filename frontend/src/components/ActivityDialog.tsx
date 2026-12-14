import { useEffect, useState } from "react";
import { Dialog, ErrorText } from "@/components/ui";
import { listActivity } from "@/lib/api";
import type { Activity } from "@/lib/kanban";

type ActivityDialogProps = {
  boardId: number;
  onClose: () => void;
};

const formatWhen = (isoDateTime: string) =>
  new Date(isoDateTime).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

/** The board's history: who changed what, newest first. */
export const ActivityDialog = ({ boardId, onClose }: ActivityDialogProps) => {
  const [activity, setActivity] = useState<Activity[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    listActivity(boardId).then(setActivity, () => setFailed(true));
  }, [boardId]);

  return (
    <Dialog title="Activity" onClose={onClose}>
      <ErrorText>{failed && "Could not load the activity."}</ErrorText>
      {activity?.length === 0 && (
        <p className="text-sm text-[var(--gray-text)]">Nothing has happened yet.</p>
      )}
      <ol className="max-h-[60vh] space-y-3 overflow-y-auto">
        {activity?.map((entry, index) => (
          <li
            key={index}
            className="border-l-2 border-[var(--accent-yellow)] pl-3 text-sm leading-6"
          >
            <span className="text-[var(--navy-dark)]">{entry.message}</span>
            <span className="block text-xs text-[var(--gray-text)]">
              {entry.actor}, {formatWhen(entry.createdAt)}
            </span>
          </li>
        ))}
      </ol>
    </Dialog>
  );
};
