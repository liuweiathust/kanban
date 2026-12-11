// Shared view types for the board UI. Safe to import from client components
// (no server-only dependencies).

export interface BoardMemberView {
  id: string;
  name: string;
  email: string;
  image: string | null;
  role: "owner" | "member";
}

export interface LabelView {
  id: string;
  name: string;
  color: string;
}

export interface CardView {
  id: string;
  columnId: string;
  title: string;
  description: string | null;
  position: number;
  dueDate: string | null; // ISO
  assigneeId: string | null;
  labelIds: string[];
  commentCount: number;
  checklist: ChecklistItemView[];
}

export interface ColumnView {
  id: string;
  name: string;
  position: number;
  cards: CardView[];
}

export interface BoardData {
  id: string;
  name: string;
  ownerId: string;
  currentUserId: string;
  currentUserRole: "owner" | "member";
  members: BoardMemberView[];
  labels: LabelView[];
  columns: ColumnView[];
}

export interface ChecklistItemView {
  id: string;
  text: string;
  done: boolean;
  position: number;
}

export interface AttachmentView {
  id: string;
  filename: string;
  contentType: string;
  size: number;
  url: string;
  isImage: boolean;
}

export interface CommentView {
  id: string;
  cardId: string;
  authorId: string | null;
  authorName: string;
  body: string;
  createdAt: string; // ISO
  editedAt: string | null; // ISO, set when the author edited it
  attachments: AttachmentView[];
}

export interface ActivityView {
  id: string;
  type: string;
  actorId: string | null;
  actorName: string;
  cardId: string | null;
  cardTitle: string | null;
  meta: Record<string, unknown> | null;
  createdAt: string; // ISO
}

export interface CardDetail {
  comments: CommentView[];
  activity: ActivityView[];
}
