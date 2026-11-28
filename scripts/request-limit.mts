// 回数制限の判定（GitHub Actions の「回数制限」ステップ）。
// 制限に当たるときは出力 reason に理由を書く。数え上げ（gh）はワークフロー側で行い、環境変数で渡す。
import { requestLimitReason } from "../src/domain/request.ts";
import { setOutput } from "../src/infrastructure/github-actions.ts";

const num = (v: string | undefined, fallback: number): number => {
  const n = Number(v);
  return v !== undefined && v !== "" && Number.isFinite(n) ? n : fallback;
};
const env = process.env;

const input = {
  totalToday: num(env.TOTAL, 0),
  mineToday: num(env.MINE, 0),
  runsOnIssue: num(env.ACKS, 0),
  fromForm: env.FROM_FORM === "true",
  author: env.AUTHOR ?? "",
  owner: env.OWNER ?? "",
  ownerApproved: env.EVENT_ACTION === "labeled" && env.EVENT_LABEL === "approved" && env.ACTOR !== undefined && env.ACTOR === env.OWNER,
  limits: {
    perUserPerDay: num(env.PER_USER_PER_DAY, 3),
    totalPerDay: num(env.TOTAL_PER_DAY, 30),
    runsPerIssue: num(env.RUNS_PER_ISSUE, 3),
  },
};

console.log(`total=${input.totalToday} mine=${input.mineToday} acks=${input.runsOnIssue} from_form=${input.fromForm} owner_approved=${input.ownerApproved}`);
const reason = requestLimitReason(input);
if (reason) {
  console.log(`制限: ${reason}`);
  setOutput("reason", reason);
}
