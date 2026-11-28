// 型ガード（信頼できない入力を検査するときの共通部品）
export const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
export const isStr = (v: unknown): v is string => typeof v === "string";
export const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr);
export const isPositiveInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v > 0;
