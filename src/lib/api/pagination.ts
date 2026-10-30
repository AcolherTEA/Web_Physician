export type PageResponse<T> = {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
};

/** Default page size when the API omits `size` (backend default). */
export const DEFAULT_PAGE_SIZE = 20;

/** Maximum `size` accepted by the backend. */
export const MAX_PAGE_SIZE = 100;

export function pageContent<T>(page: PageResponse<T> | undefined | null): T[] {
  return page?.content ?? [];
}

export function appendPageParams(
  search: URLSearchParams,
  page?: number,
  size?: number,
) {
  if (page != null && page >= 0) search.set("page", String(page));
  if (size != null && size >= 1) search.set("size", String(Math.min(size, MAX_PAGE_SIZE)));
}
