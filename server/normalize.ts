export function validUsername(s: string) {
  return /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(s) && !s.includes("--");
}
export function normalize(p: any) {
  const repo = typeof p.repository_url === "string" ? p.repository_url.split("/repos/")[1] : "";
  return {
    id: p.id,
    title: p.title,
    repository: repo,
    url: p.html_url,
    status: p.pull_request?.merged_at
      ? "merged"
      : p.state === "closed"
        ? "closed"
        : p.draft
          ? "draft"
          : "open",
    date: p.pull_request?.merged_at || p.created_at,
    createdAt: p.created_at,
    closedAt: p.closed_at || null,
    mergedAt: p.pull_request?.merged_at || null,
    updated: p.updated_at,
    description: (p.body || "").slice(0, 6000),
    author: p.user?.login,
  };
}
function stringHash(s: string) {
  let n = 2166136261;
  for (let i = 0; i < s.length; i++) n = Math.imul(n ^ s.charCodeAt(i), 16777619);
  return n >>> 0;
}
export function normalizeGraphQL(node: any) {
  const repo = node.repository?.nameWithOwner || "";
  const url = node.url || "";
  const number = node.number;
  const id = Number(node.fullDatabaseId) || stringHash(`${repo}#${number}`) || 1;
  return {
    id,
    title: node.title || "",
    repository: repo,
    url,
    status: node.mergedAt
      ? "merged"
      : node.state === "CLOSED"
        ? "closed"
        : node.isDraft
          ? "draft"
          : "open",
    date: node.mergedAt || node.createdAt,
    createdAt: node.createdAt,
    closedAt: node.closedAt || null,
    mergedAt: node.mergedAt || null,
    updated: node.updatedAt,
    description: (node.body || "").slice(0, 6000),
    author: node.author?.login,
  };
}
export function filterReviewers(
  reviews: { user?: { login?: string; type?: string } | null }[],
  author: string | undefined,
  limit = 5,
) {
  const seen = new Set<string>();
  const out: string[] = [];
  const owner = author?.toLowerCase();
  for (const review of reviews) {
    const login = review.user?.login;
    if (!login || review.user?.type === "Bot") continue;
    if (/\[bot\]$/i.test(login)) continue;
    if (owner && login.toLowerCase() === owner) continue;
    if (seen.has(login)) continue;
    seen.add(login);
    out.push(login);
    if (out.length >= limit) break;
  }
  return out;
}
