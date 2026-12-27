import { revalidatePath } from "next/cache";

/** Cached pages that show vote counts or rankings. */
export const BOARD_PATHS = [
  "/",
  "/leaderboard/weekly",
  "/leaderboard/monthly",
  "/leaderboard/yearly",
  "/leaderboard/all-time",
];

/** Call after anything that changes a vote, a rank or a listed product. */
export function revalidateBoards(): void {
  for (const path of BOARD_PATHS) revalidatePath(path);
}
