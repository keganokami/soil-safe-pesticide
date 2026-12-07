import Link from "next/link";
import { toResidentWording } from "@/domain/display";
import { normalizeControlClaim, type Verdict } from "@/domain/verdict";
import { LEVEL_STYLE } from "./verdict-style";

/** 農薬・特定防除資材の根拠: 川・土への影響評価 */
export function PesticideBasis({ v }: { v: Verdict }) {
  return (
    <>
      <ul className="space-y-4">
        {(
          [
            ["川への影響", v.soilAssessment.aquaticRiskOnSpill],
            ["土壌移動性", v.soilAssessment.mobility],
            ["土壌残留性", v.soilAssessment.persistence],
            ["土壌生物への影響（参考）", v.soilAssessment.soilOrganisms],
          ] as const
        ).map(([label, a]) => (
          <li key={label}>
            <div className="flex items-center gap-2">
              <span className="font-bold">{label}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${LEVEL_STYLE[a.level]}`}>リスク{a.level}</span>
            </div>
            {"labelWarning" in a && a.labelWarning && (
              <p className="mt-1 text-xs font-bold text-muted">ラベルの水産動植物の注意: {a.labelWarning}</p>
            )}
            <p className="mt-1 text-sm leading-relaxed text-stone-700">{a.detail}</p>
          </li>
        ))}
      </ul>
      <Link href="/criteria/" className="mt-4 inline-flex min-h-11 items-center text-sm font-bold text-primary underline underline-offset-2">
        リスクの区分と判定のしかた（判定基準）
      </Link>
    </>
  );
}

type Tone = "good" | "warn" | "bad" | "neutral";
const TONE: Record<Tone, string> = {
  good: "bg-ok-soft text-ok-strong",
  warn: "bg-caution-soft text-caution-strong",
  bad: "bg-danger-soft text-danger-strong",
  neutral: "bg-stone-200 text-stone-700",
};

/** 農薬以外の資材の根拠: 成分の公開状況・防除をうたっていないか・薄め方とこぼれの注意（チップは文字で状態を示す） */
export function MaterialBasis({ v }: { v: Verdict }) {
  const m = v.materialAssessment;
  if (!m) return <p className="text-sm text-stone-700">根拠の情報がありません。</p>;
  const claim = normalizeControlClaim(m.controlClaim);
  const items: { title: string; chips: { text: string; tone: Tone }[] }[] = [
    {
      title: "成分の公開状況",
      chips: [
        { text: m.disclosure, tone: m.disclosure === "全成分公表" ? "good" : m.disclosure === "主な成分のみ公表" ? "warn" : "bad" },
        { text: `種類: ${m.materialType}`, tone: "neutral" },
        { text: `由来: ${m.origin}`, tone: m.origin === "その他・不明" ? "warn" : "good" },
      ],
    },
    {
      title: "うたい文句",
      chips: [{ text: claim, tone: claim === "うたっていない" ? "good" : claim === "殺虫・殺菌などをうたう" ? "bad" : "warn" }],
    },
    // 第10版の項目。古いデータに無ければ出さない
    ...(m.maker || m.qualityMark
      ? [
          {
            title: "国内のメーカー・販売元と品質の表示",
            chips: [
              ...(m.maker ? [{ text: `国内のメーカー・販売元: ${m.maker}`, tone: (m.maker === "国内で確認できる" ? "good" : "warn") as Tone }] : []),
              ...(m.qualityMark ? [{ text: `品質を保証する表示: ${m.qualityMark}`, tone: (m.qualityMark === "あり" ? "good" : "neutral") as Tone }] : []),
            ],
          },
        ]
      : []),
    {
      title: "薄め方・こぼれの注意",
      chips: [
        { text: `使い方: ${m.dilution}`, tone: m.dilution === "そのまま使う" ? "good" : m.dilution === "不明" ? "warn" : "neutral" },
        { text: `水生生物への注意: ${m.aquaticNotice}`, tone: m.aquaticNotice === "強い注意あり" ? "bad" : m.aquaticNotice === "注意なし" ? "good" : "warn" },
        { text: `毒物・劇物: ${m.poisonous}`, tone: m.poisonous === "該当しない" ? "good" : m.poisonous === "不明" ? "warn" : "bad" },
      ],
    },
  ];
  return (
    <>
      <ul className="space-y-4">
        {items.map((it) => (
          <li key={it.title}>
            <span className="font-bold">{it.title}</span>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {it.chips.map((c) => (
                <li key={c.text} className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${TONE[c.tone]}`}>
                  {c.text}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      {m.detail && <p className="mt-4 text-sm leading-relaxed text-stone-700">{toResidentWording(m.detail)}</p>}
      <Link href="/criteria/#non-pesticide" className="mt-4 inline-flex min-h-11 items-center text-sm font-bold text-primary underline underline-offset-2">
        農薬以外の資材の判定のしかた（判定基準）
      </Link>
    </>
  );
}
