import { materialBadgeOf } from "@/domain/display";
import type { MaterialCategory, MaterialType } from "@/domain/verdict";
import { Beaker, Sprout } from "./icons";

/**
 * 資材の区分の目印。一覧・検索結果・結果ページの見出しの横に、同じ位置（商品名のすぐ下の行の先頭）・同じ形で出す。
 * 判定チップ（丸）と区別するため角丸四角＋枠線。色だけに頼らず、アイコンと文字で区別する
 */
export function MaterialBadge({
  category,
  registrationNumber,
  materialType,
  onDark,
}: {
  category: MaterialCategory;
  registrationNumber: string;
  materialType?: MaterialType;
  /** 判定の色つきの背景（結果ページの見出し）の上に置くとき */
  onDark?: boolean;
}) {
  const b = materialBadgeOf(category, registrationNumber, materialType);
  const Icon = b.kind === "pesticide" ? Beaker : Sprout;
  const tone =
    b.kind === "pesticide"
      ? `${onDark ? "bg-white" : "bg-stone-100"} border-stone-300 text-stone-700`
      : `${onDark ? "bg-white" : "bg-material-soft"} border-material-strong/40 text-material-strong`;
  return (
    <span className={`inline-flex max-w-full shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-bold ${tone}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span className="min-w-0 break-words">
        {b.label}
        {b.sub && <span className="font-normal">・{b.sub}</span>}
      </span>
    </span>
  );
}
