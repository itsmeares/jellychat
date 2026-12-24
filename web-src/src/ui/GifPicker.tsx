import { useEffect, useState } from "react";
import { type FoundGif, GiphyError, findGifs } from "../core/giphy";
import poweredBy from "../theme/powered-by-giphy.png";

// A free key allows 100 searches an hour for everyone together, so wait until someone stops typing.
const typingPauseMs = 500;

function problem(error: unknown): string {
  const status = error instanceof GiphyError ? error.status : 0;
  if (status === 429) return "This server used up its GIF searches for now. Try again later.";
  if (status === 401 || status === 403)
    return "GIPHY does not accept the key of this server. Tell the server owner.";
  return "Could not reach GIPHY. Try again.";
}

export function GifPicker({ apiKey, onPick }: { apiKey: string; onPick: (gif: FoundGif) => void }) {
  const [search, setSearch] = useState("");
  const [gifs, setGifs] = useState<FoundGif[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(
      () => {
        findGifs(apiKey, search, controller.signal).then(
          (found) => {
            setGifs(found);
            setError("");
          },
          (failure) => {
            if (!controller.signal.aborted) {
              setGifs([]);
              setError(problem(failure));
            }
          },
        );
      },
      search ? typingPauseMs : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [apiKey, search]);

  const columns: FoundGif[][] = [[], []];
  const heights = [0, 0];
  gifs?.forEach((gif) => {
    const column = heights[0] <= heights[1] ? 0 : 1;
    columns[column].push(gif);
    heights[column] += gif.height / gif.width;
  });

  return (
    <>
      <input
        type="search"
        placeholder="Search GIPHY"
        value={search}
        maxLength={50}
        autoFocus
        onChange={(event) => setSearch(event.target.value)}
        aria-label="Search GIFs"
      />
      <div className="jc-gifs" aria-busy={gifs === null}>
        {columns.map((column, index) => (
          <div key={index}>
            {column.map((gif) => (
              <button
                key={gif.id}
                type="button"
                aria-label={gif.title}
                style={{ aspectRatio: `${gif.width} / ${gif.height}` }}
                onClick={() => onPick(gif)}
              >
                <img src={gif.url} alt="" loading="lazy" referrerPolicy="no-referrer" />
              </button>
            ))}
          </div>
        ))}
      </div>
      {error ? (
        <p className="none" role="status">
          {error}
        </p>
      ) : (
        gifs?.length === 0 && (
          <p className="none" role="status">
            No GIFs match "{search}".
          </p>
        )
      )}
      <img className="jc-giphy" src={poweredBy} alt="Powered by GIPHY" width={150} />
    </>
  );
}
