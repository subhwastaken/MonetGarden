import { normalize, normalizeGraphQL } from "./normalize.js";
export const MAX_PRS = 1000;
export const PAGE_SIZE = 100;
type FetchLike = typeof fetch;
export type PageProgress = { loaded: number; total: number; page: number };
export type GardenResult = {
  contributions: ReturnType<typeof normalize>[];
  total: number;
  partial: boolean;
  notice?: string;
};
function githubError(status: number, message?: string) {
  return Object.assign(
    Error(
      message ||
        (status === 404
          ? "GitHub profile not found."
          : status === 403 || status === 429
            ? "GitHub rate limit reached. Please try again later."
            : "GitHub is unavailable. Please try again."),
    ),
    {
      status:
        status === 404
          ? 404
          : status === 403 || status === 429
            ? 429
            : 502,
    },
  );
}
const GRAPHQL_QUERY = `query($q:String!,$after:String){search(query:$q,type:ISSUE,first:100,after:$after){issueCount pageInfo{hasNextPage endCursor}nodes{... on PullRequest{fullDatabaseId number title url state isDraft createdAt closedAt mergedAt updatedAt body repository{nameWithOwner} author{login}}}}}`;
async function fetchViaGraphQL(
  username: string,
  token: string,
  fetchImpl: FetchLike,
  onPage?: (p: PageProgress) => void,
): Promise<GardenResult> {
  const contributions: ReturnType<typeof normalize>[] = [];
  let after: string | null = null;
  let total = 0;
  let page = 0;
  let partial = false;
  let notice: string | undefined;
  while (contributions.length < MAX_PRS) {
    let r: Response;
    try {
      r = await fetchImpl("https://api.github.com/graphql", {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "User-Agent": "MonetGarden",
        },
        body: JSON.stringify({
          query: GRAPHQL_QUERY,
          variables: {
            q: `author:${username} is:pr is:public sort:updated-desc`,
            after,
          },
        }),
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      if (contributions.length) {
        partial = true;
        notice = "GitHub stopped responding. Showing the pull requests already loaded.";
        break;
      }
      throw githubError(502);
    }
    if (!r.ok) {
      if (contributions.length) {
        partial = true;
        notice = "GitHub rate limit reached. Showing the pull requests already loaded.";
        break;
      }
      throw githubError(r.status);
    }
    let data: any;
    try {
      data = await r.json();
    } catch {
      throw githubError(502);
    }
    if (data?.errors?.length) {
      if (contributions.length) {
        partial = true;
        notice = "GitHub returned an error. Showing the pull requests already loaded.";
        break;
      }
      throw githubError(502, "GitHub could not list this profile's pull requests.");
    }
    const search = data?.data?.search;
    if (!search) throw githubError(502);
    total = Number(search.issueCount) || 0;
    const nodes = (search.nodes || []).filter(Boolean);
    page++;
    for (const node of nodes) {
      if (contributions.length >= MAX_PRS) break;
      contributions.push(normalizeGraphQL(node));
    }
    if (total > MAX_PRS) {
      partial = true;
      notice = `Showing the newest ${MAX_PRS} of ${total} public pull requests.`;
    }
    onPage?.({ loaded: contributions.length, total: Math.max(total, contributions.length), page });
    if (
      !nodes.length ||
      !search.pageInfo?.hasNextPage ||
      !search.pageInfo?.endCursor ||
      contributions.length >= MAX_PRS
    )
      break;
    after = search.pageInfo.endCursor;
  }
  return { contributions, total: Math.max(total, contributions.length), partial, notice };
}
async function fetchViaRest(
  username: string,
  token: string | undefined,
  fetchImpl: FetchLike,
  onPage?: (p: PageProgress) => void,
): Promise<GardenResult> {
  const contributions: ReturnType<typeof normalize>[] = [];
  let total = 0;
  let page = 0;
  let partial = false;
  let notice: string | undefined;
  const maxPages = MAX_PRS / PAGE_SIZE;
  while (page < maxPages) {
    page++;
    let r: Response;
    try {
      r = await fetchImpl(
        "https://api.github.com/search/issues?q=" +
          encodeURIComponent(`author:${username} is:pr is:public`) +
          `&sort=updated&order=desc&per_page=${PAGE_SIZE}&page=${page}`,
        {
          headers: {
            Accept: "application/vnd.github+json",
            "User-Agent": "MonetGarden",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          signal: AbortSignal.timeout(15000),
        },
      );
    } catch {
      if (contributions.length) {
        partial = true;
        notice = "GitHub stopped responding. Showing the pull requests already loaded.";
        break;
      }
      throw githubError(502);
    }
    if (!r.ok) {
      if (contributions.length && (r.status === 403 || r.status === 429 || r.status >= 500)) {
        partial = true;
        notice = "GitHub rate limit reached. Showing the pull requests already loaded.";
        break;
      }
      throw githubError(r.status);
    }
    let data: any;
    try {
      data = await r.json();
    } catch {
      throw githubError(502);
    }
    total = Number(data.total_count) || 0;
    const items = Array.isArray(data.items) ? data.items : [];
    for (const item of items) {
      if (contributions.length >= MAX_PRS) break;
      contributions.push(normalize(item));
    }
    if (total > MAX_PRS) {
      partial = true;
      notice = `Showing the newest ${MAX_PRS} of ${total} public pull requests.`;
    }
    onPage?.({ loaded: contributions.length, total: Math.max(total, contributions.length), page });
    if (items.length < PAGE_SIZE || contributions.length >= MAX_PRS || contributions.length >= total)
      break;
  }
  return { contributions, total: Math.max(total, contributions.length), partial, notice };
}
export async function fetchAllPullRequests(opts: {
  username: string;
  token?: string;
  fetchImpl?: FetchLike;
  onPage?: (p: PageProgress) => void;
}): Promise<GardenResult> {
  const fetchImpl = opts.fetchImpl || fetch;
  if (opts.token) {
    try {
      return await fetchViaGraphQL(opts.username, opts.token, fetchImpl, opts.onPage);
    } catch (e: any) {
      // Invalid or exhausted GraphQL token: fall back to public REST search.
      if (e?.status === 404) throw e;
    }
  }
  return fetchViaRest(opts.username, opts.token, fetchImpl, opts.onPage);
}
