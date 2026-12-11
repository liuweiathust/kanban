/**
 * Seed script: creates two demo users and a shared board with sample data.
 * Run with: npm run db:seed
 *
 * Uses relative imports (not the "@/" alias) so it runs under tsx directly.
 */
import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { inArray } from "drizzle-orm";
import bcrypt from "bcryptjs";
import * as schema from "./schema";

const {
  users,
  boards,
  boardMembers,
  columns,
  cards,
  labels,
  cardLabels,
  comments,
  checklistItems,
  activity,
} = schema;

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  const demoEmails = ["alice@example.com", "bob@example.com"];

  // Clean up any previous demo data (cascades remove their boards/cards).
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.email, demoEmails));
  if (existing.length) {
    await db.delete(users).where(
      inArray(
        users.id,
        existing.map((u) => u.id),
      ),
    );
  }

  const passwordHash = await bcrypt.hash("password123", 10);
  const [alice, bob] = await db
    .insert(users)
    .values([
      { name: "Alice", email: "alice@example.com", passwordHash },
      { name: "Bob", email: "bob@example.com", passwordHash },
    ])
    .returning();

  const [board] = await db
    .insert(boards)
    .values({ name: "Website Redesign", ownerId: alice.id })
    .returning();

  await db.insert(boardMembers).values([
    { boardId: board.id, userId: alice.id, role: "owner" },
    { boardId: board.id, userId: bob.id, role: "member" },
  ]);

  const [todo, doing, done] = await db
    .insert(columns)
    .values([
      { boardId: board.id, name: "To Do", position: 0 },
      { boardId: board.id, name: "In Progress", position: 1 },
      { boardId: board.id, name: "Done", position: 2 },
    ])
    .returning();

  const [bug, feature] = await db
    .insert(labels)
    .values([
      { boardId: board.id, name: "bug", color: "#ef4444" },
      { boardId: board.id, name: "feature", color: "#3b82f6" },
    ])
    .returning();

  const soon = new Date();
  soon.setDate(soon.getDate() + 2);
  const overdue = new Date();
  overdue.setDate(overdue.getDate() - 1);

  const insertedCards = await db
    .insert(cards)
    .values([
      {
        columnId: todo.id,
        title: "Design new landing page",
        description: "Hero, features, pricing sections",
        position: 0,
        assigneeId: bob.id,
        dueDate: soon,
      },
      { columnId: todo.id, title: "Audit current analytics", position: 1 },
      {
        columnId: doing.id,
        title: "Fix mobile nav overlap",
        position: 0,
        assigneeId: alice.id,
        dueDate: overdue,
      },
      { columnId: done.id, title: "Set up staging environment", position: 0 },
    ])
    .returning();

  // Attach a couple of labels.
  await db.insert(cardLabels).values([
    { cardId: insertedCards[0].id, labelId: feature.id },
    { cardId: insertedCards[2].id, labelId: bug.id },
  ]);

  // Comments on the landing-page card.
  await db.insert(comments).values([
    {
      cardId: insertedCards[0].id,
      authorId: alice.id,
      body: "Let's keep the hero simple and lead with the product screenshot.",
    },
    {
      cardId: insertedCards[0].id,
      authorId: bob.id,
      body: "Agreed. I'll draft the pricing section this week.",
    },
  ]);

  // Checklist on the landing-page card.
  await db.insert(checklistItems).values([
    { cardId: insertedCards[0].id, text: "Wireframe hero", done: true, position: 0 },
    { cardId: insertedCards[0].id, text: "Write pricing copy", done: false, position: 1 },
    { cardId: insertedCards[0].id, text: "Export assets", done: false, position: 2 },
  ]);

  // A little activity history.
  await db.insert(activity).values([
    {
      boardId: board.id,
      actorId: alice.id,
      type: "card.created",
      cardId: insertedCards[0].id,
    },
    {
      boardId: board.id,
      actorId: bob.id,
      type: "comment.added",
      cardId: insertedCards[0].id,
    },
    {
      boardId: board.id,
      actorId: alice.id,
      type: "member.added",
      meta: { memberName: "Bob" },
    },
  ]);

  console.log("Seeded:");
  console.log("  users: alice@example.com / bob@example.com (password: password123)");
  console.log(`  board: ${board.name} (${board.id})`);
  console.log(`  columns: 3, cards: ${insertedCards.length}, labels: 2`);
  console.log("  + comments, checklist, and activity on the landing-page card");

  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
