// Supabase/PostgREST returns at most 1000 rows per request by default.
// fetchAllRows pages through the result with .range() so callers get every row.
//
// PERF: the first page is fetched alone; if it is full, the remaining pages are
// fetched in parallel batches (default 4 at a time) instead of one after the
// other. Pages are always joined in page order, so the result is identical to
// the old sequential version - only faster for tenants with > 1000 rows.
//
// Usage:
//   const { data, error } = await fetchAllRows((from, to) =>
//     supabase.from("leads").select("*").eq("tenant_id", t)
//       .order("created_at", { ascending: false })
//       .order("id", { ascending: true })      // stable order across pages
//       .range(from, to)
//   );
export const PAGE_SIZE = 1000;
export const HARD_CAP = 100000; // safety stop so one request can't run forever
export const PARALLEL_PAGES = 4;

export async function fetchAllRows(
  buildPage,
  { pageSize = PAGE_SIZE, cap = HARD_CAP, parallel = PARALLEL_PAGES } = {}
) {
  const all = [];

  const first = await buildPage(0, pageSize - 1);
  if (first.error) return { data: all, error: first.error };
  const firstRows = first.data || [];
  all.push(...firstRows);
  if (firstRows.length < pageSize) {
    return { data: all, error: null, truncated: false };
  }

  for (let start = pageSize; start < cap; start += pageSize * parallel) {
    const batch = [];
    for (let i = 0; i < parallel; i += 1) {
      const from = start + i * pageSize;
      if (from >= cap) break;
      batch.push(buildPage(from, from + pageSize - 1));
    }
    const results = await Promise.all(batch);
    let done = false;
    for (const res of results) {
      if (res.error) return { data: all, error: res.error };
      const rows = res.data || [];
      all.push(...rows);
      if (rows.length < pageSize) {
        done = true;
        break;
      }
    }
    if (done) break;
  }
  return { data: all, error: null, truncated: all.length >= cap };
}
