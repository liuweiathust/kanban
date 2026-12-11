import { notFound } from "next/navigation";
import { getBoardData } from "@/lib/data/boards";
import { AuthzError } from "@/lib/auth/authz";
import { BoardView } from "@/components/board/BoardView";

export default async function BoardPage({
  params,
  searchParams,
}: {
  params: Promise<{ boardId: string }>;
  searchParams: Promise<{ card?: string }>;
}) {
  const { boardId } = await params;
  const { card } = await searchParams;

  let data;
  try {
    data = await getBoardData(boardId);
  } catch (err) {
    if (err instanceof AuthzError || (err as Error).message === "NOT_FOUND") {
      notFound();
    }
    throw err;
  }

  return <BoardView initialData={data} initialCardId={card ?? null} />;
}
