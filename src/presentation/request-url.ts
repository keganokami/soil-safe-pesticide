import { TITLE_PREFIX } from "../domain/request";

const REPO_URL = process.env.NEXT_PUBLIC_REPO_URL ?? "";
// Googleフォーム（GitHubアカウント不要）。未設定なら GitHub Issue にフォールバック
const FORM_URL = process.env.NEXT_PUBLIC_REQUEST_FORM_URL ?? "";
const FORM_NAME_ENTRY = process.env.NEXT_PUBLIC_REQUEST_FORM_NAME_ENTRY ?? ""; // 例: entry.123456789

export function requestUrl(query: string): string | null {
  if (FORM_URL) {
    if (!FORM_NAME_ENTRY) return FORM_URL;
    const u = new URL(FORM_URL);
    u.searchParams.set("usp", "pp_url");
    u.searchParams.set(FORM_NAME_ENTRY, query);
    return u.toString();
  }
  if (REPO_URL) return `${REPO_URL}/issues/new?template=request.yml&title=${encodeURIComponent(`${TITLE_PREFIX}${query}`)}`;
  return null;
}
