import { isValidIsbn, normalizeIsbn } from "./reading-logic";

export interface BookCandidate {
  title: string;
  authors: string | null;
  isbn: string | null;
  ol_key: string | null;
  cover_url: string | null;
  total_pages: number | null;
  year: number | null;
}

interface OLDoc {
  key?: string;
  title?: string;
  author_name?: string[];
  isbn?: string[];
  cover_i?: number;
  number_of_pages_median?: number;
  first_publish_year?: number;
}

const FIELDS = "key,title,author_name,isbn,cover_i,number_of_pages_median,first_publish_year";

export function coverUrl(coverId: number | undefined, isbn: string | null, size: "S" | "M" | "L" = "M"): string | null {
  if (coverId) return `https://covers.openlibrary.org/b/id/${coverId}-${size}.jpg`;
  if (isbn) return `https://covers.openlibrary.org/b/isbn/${isbn}-${size}.jpg?default=false`;
  return null;
}

export function parseSearch(json: { docs?: OLDoc[] }, wantedIsbn?: string): BookCandidate[] {
  return (json.docs ?? [])
    .filter((d) => d.title)
    .map((d) => {
      const isbn = wantedIsbn ?? d.isbn?.find((i) => i.length === 13) ?? d.isbn?.[0] ?? null;
      return {
        title: d.title!,
        authors: d.author_name?.slice(0, 3).join(", ") ?? null,
        isbn,
        ol_key: d.key ?? null,
        cover_url: coverUrl(d.cover_i, isbn),
        total_pages: d.number_of_pages_median ?? null,
        year: d.first_publish_year ?? null,
      };
    });
}

/** Search Open Library (public API, CORS-enabled, no key). An ISBN query searches by ISBN. */
export async function searchBooks(query: string, fetchFn: typeof fetch = fetch, signal?: AbortSignal): Promise<BookCandidate[]> {
  const q = query.trim();
  if (!q) return [];
  const isbn = isValidIsbn(q) ? normalizeIsbn(q) : null;
  const url = isbn
    ? `https://openlibrary.org/search.json?isbn=${isbn}&fields=${FIELDS}&limit=5`
    : `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&fields=${FIELDS}&limit=12`;
  const res = await fetchFn(url, { signal, headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Open Library ${res.status}`);
  return parseSearch(await res.json(), isbn ?? undefined);
}
