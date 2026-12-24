import type { Gif } from "./types";

export type FoundGif = Gif & { id: string; title: string };

type Answer = {
  data?: {
    id?: string;
    title?: string;
    images?: { fixed_width?: { url?: string; webp?: string; width?: string; height?: string } };
  }[];
  meta?: { status?: number; response_id?: string };
};

const maxQuery = 50;

export class GiphyError extends Error {
  constructor(readonly status: number) {
    super("GIPHY answered " + status);
  }
}

/** Search GIPHY, or get what is popular now when the search is empty. GIPHY requires this to run in the browser, without a proxy or a cache. */
export async function findGifs(
  key: string,
  search: string,
  signal: AbortSignal,
): Promise<FoundGif[]> {
  const q = search.trim().slice(0, maxQuery);
  const query = new URLSearchParams({ api_key: key, limit: "24", rating: "pg-13" });
  if (q) {
    query.set("q", q);
    query.set("lang", navigator.language.slice(0, 2));
  }
  const response = await fetch(
    `https://api.giphy.com/v1/gifs/${q ? "search" : "trending"}?${query}`,
    { signal, referrerPolicy: "no-referrer", credentials: "omit" },
  );
  if (!response.ok) throw new GiphyError(response.status);
  const answer = (await response.json()) as Answer;
  // GIPHY sends an empty answer without an id when its own search is down.
  if (!answer.meta?.response_id) throw new GiphyError(503);
  return (answer.data || []).flatMap((item) => {
    const picture = item.images?.fixed_width;
    const url = picture?.webp || picture?.url;
    const width = Number(picture?.width);
    const height = Number(picture?.height);
    return item.id && url && width > 0 && height > 0
      ? { id: item.id, title: item.title?.trim() || "GIF", url, width, height }
      : [];
  });
}
