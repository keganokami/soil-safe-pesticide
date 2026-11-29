// タブのキー操作（WAI-ARIA Tabs、自動切替）。純粋関数

/** 押されたキーに応じて次に選ぶタブ。←/→ は端で回り込み、Home・End は先頭・末尾。対象外のキーは null */
export function nextTab<T extends string>(ids: readonly T[], current: T, key: string): T | null {
  const i = ids.indexOf(current);
  if (i < 0 || ids.length === 0) return null;
  switch (key) {
    case "ArrowRight":
      return ids[(i + 1) % ids.length];
    case "ArrowLeft":
      return ids[(i - 1 + ids.length) % ids.length];
    case "Home":
      return ids[0];
    case "End":
      return ids[ids.length - 1];
    default:
      return null;
  }
}
