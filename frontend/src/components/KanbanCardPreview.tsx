import { CardFace } from "@/components/KanbanCard";
import type { Card } from "@/lib/kanban";

type KanbanCardPreviewProps = {
  card: Card;
  overdue: boolean;
  assigneeName: string | null;
};

/** The copy of a card that follows the cursor while dragging. */
export const KanbanCardPreview = (props: KanbanCardPreviewProps) => (
  <article className="rounded-2xl border border-transparent bg-white px-4 py-4 shadow-[0_18px_32px_rgba(3,33,71,0.16)]">
    <CardFace {...props} />
  </article>
);
