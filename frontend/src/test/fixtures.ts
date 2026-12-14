import type { Profile } from "@/lib/api";
import type {
  BoardData,
  BoardDetail,
  BoardSummary,
  Card,
  Template,
} from "@/lib/kanban";

export const card = (id: string, title: string, fields: Partial<Card> = {}): Card => ({
  id,
  title,
  details: "",
  priority: "none",
  dueDate: null,
  labels: [],
  assignee: null,
  checklist: [],
  ...fields,
});

const column = (id: string, title: string, cardIds: string[], done = false) => ({
  id,
  title,
  cardIds,
  wipLimit: null,
  done,
});

export const sampleBoard: BoardData = {
  columns: [
    column("col-backlog", "Backlog", ["card-1", "card-2"]),
    column("col-discovery", "Discovery", ["card-3"]),
    column("col-progress", "In Progress", []),
    column("col-review", "Review", []),
    column("col-done", "Done", [], true),
  ],
  cards: {
    "card-1": card("card-1", "Align roadmap themes", {
      details: "Draft quarterly themes with impact statements and metrics.",
    }),
    "card-2": card("card-2", "Gather customer signals", {
      details: "Review support tags, sales notes, and churn feedback.",
    }),
    "card-3": card("card-3", "Prototype analytics view", {
      details: "Sketch initial dashboard layout and key drill-downs.",
    }),
  },
};

export const sampleProfile: Profile = {
  username: "user",
  displayName: "Gus",
  role: "admin",
};

export const sampleDetail: BoardDetail = {
  id: 7,
  name: "Roadmap",
  description: "What we build next.",
  role: "owner",
  version: 3,
  members: [
    { username: "user", displayName: "Gus", role: "owner" },
    { username: "alice", displayName: "Alice Martin", role: "editor" },
  ],
  board: sampleBoard,
};

export const sampleSummaries: BoardSummary[] = [
  {
    id: 7,
    name: "Roadmap",
    description: "What we build next.",
    role: "owner",
    owner: "Gus",
    columnCount: 5,
    cardCount: 4,
    doneCount: 1,
    updatedAt: "2026-12-14T10:00:00+00:00",
  },
  {
    id: 9,
    name: "Team chores",
    description: "",
    role: "viewer",
    owner: "Alice Martin",
    columnCount: 3,
    cardCount: 0,
    doneCount: 0,
    updatedAt: "2026-12-13T10:00:00+00:00",
  },
];

export const sampleTemplates: Template[] = [
  {
    id: "basic",
    name: "Simple",
    description: "Three columns for any kind of work.",
    columns: ["To do", "In progress", "Done"],
  },
  {
    id: "project",
    name: "Project",
    description: "From first idea to delivery.",
    columns: ["Backlog", "To do", "In progress", "Review", "Done"],
  },
];
