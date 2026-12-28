import type { Candidate, PesticideDetail } from "../domain/registration";
import type { IndexEntry } from "../domain/published";
import type { ProductLine, RequestInfo } from "../domain/request";

export interface RegistrationRepository {
  search(name: string): Promise<Candidate[]>;
  getDetail(registrationNumber: string): Promise<PesticideDetail>;
}

/** AI の考える深さ。低すぎると検索せず記憶だけで答えることがある（docs/OPERATIONS.md 9章） */
export const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof EFFORTS)[number];

/** effort を省くとモデルの既定値になる */
export type AgentRequest = { system: string; prompt: string; schema: object; model: string; effort?: Effort; maxTurns: number };

/** structured_output を返す（信頼できない出力。呼び出し側で検査する） */
export interface AgentRunner {
  run(req: AgentRequest): Promise<unknown>;
}

export interface VerdictStore {
  /** 判定ディレクトリ内の *.json の basename（.json を除く） */
  ids(): Promise<string[]>;
  /** パース済みJSON。ファイルが無ければ null。壊れたJSONは throw */
  read(id: string): Promise<unknown | null>;
  write(id: string, data: object): Promise<void>;
  remove(id: string): Promise<void>;
  writeIndex(entries: IndexEntry[]): Promise<void>;
}

export interface RequestSource {
  products(): Promise<ProductLine[]>;
  requests(): Promise<RequestInfo[]>;
  request(issue: number): Promise<RequestInfo | null>;
  save(info: RequestInfo & { issue: number }): Promise<void>;
}

export interface Clock {
  now(): Date;
}

/** report = 画面と実行サマリー両方、progress = 画面のみ */
export interface Logger {
  report(line: string): void;
  progress(line: string): void;
}
