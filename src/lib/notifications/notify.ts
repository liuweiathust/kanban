import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { notifications, users } from "@/lib/db/schema";
import { sendEmail, baseUrl } from "@/lib/email";
import { emitUserNotification } from "@/lib/realtime/emit";
import { makeT, type TFunction } from "@/lib/i18n";
import { isLocale, defaultLocale } from "@/lib/i18n/config";
import { resolvePrefs, prefKey, type NotificationType } from "./prefs";

export interface NotifyInput {
  recipientId: string;
  actorId: string | null;
  type: NotificationType;
  boardId: string;
  cardId?: string | null;
  data: Record<string, unknown>;
}

function cardLink(boardId: string, cardId?: string | null): string {
  return `${baseUrl()}/boards/${boardId}${cardId ? `?card=${cardId}` : ""}`;
}

function emailBody(
  type: NotificationType,
  data: Record<string, unknown>,
  link: string,
  t: TFunction,
): { subject: string; text: string } {
  const card = String(data.cardTitle ?? t("email.aCard"));
  const board = String(data.boardName ?? t("email.aBoard"));
  const actor = String(data.actorName ?? t("email.someone"));
  const snippet = data.snippet ? `\n\n"${String(data.snippet)}"` : "";
  const vars = { card, board, actor, snippet, link };
  switch (type) {
    case "assigned":
      return {
        subject: t("email.assignedSubject", vars),
        text: t("email.assignedBody", vars),
      };
    case "comment":
      return {
        subject: t("email.commentSubject", vars),
        text: t("email.commentBody", vars),
      };
    case "mention":
      return {
        subject: t("email.mentionSubject", vars),
        text: t("email.mentionBody", vars),
      };
    case "due_soon":
      return {
        subject: t("email.dueSoonSubject", vars),
        text: t("email.dueSoonBody", vars),
      };
    case "overdue":
      return {
        subject: t("email.overdueSubject", vars),
        text: t("email.overdueBody", vars),
      };
  }
}

/**
 * Deliver a notification to one recipient across their enabled channels.
 * Never self-notifies and never throws — notifications are best-effort.
 */
export async function notify(input: NotifyInput): Promise<void> {
  try {
    if (input.recipientId === input.actorId) return;

    const [u] = await db
      .select({
        email: users.email,
        prefs: users.notificationPrefs,
        locale: users.locale,
      })
      .from(users)
      .where(eq(users.id, input.recipientId))
      .limit(1);
    if (!u) return;

    const channel = resolvePrefs(u.prefs)[prefKey(input.type)];

    if (channel.inApp) {
      await db.insert(notifications).values({
        userId: input.recipientId,
        type: input.type,
        boardId: input.boardId,
        cardId: input.cardId ?? null,
        actorId: input.actorId,
        data: input.data,
      });
      // Push a real-time nudge so the recipient's bell updates immediately.
      emitUserNotification(input.recipientId);
    }
    if (channel.email) {
      const link = cardLink(input.boardId, input.cardId ?? undefined);
      const t = makeT(isLocale(u.locale) ? u.locale : defaultLocale);
      const { subject, text } = emailBody(input.type, input.data, link, t);
      await sendEmail({ to: u.email, subject, text });
    }
  } catch (err) {
    console.error("notify failed", input.type, err);
  }
}

export async function notifyMany(
  recipientIds: string[],
  input: Omit<NotifyInput, "recipientId">,
): Promise<void> {
  for (const id of [...new Set(recipientIds)]) {
    await notify({ ...input, recipientId: id });
  }
}
