// ============================================================
// 대상·환경 — 테스트 계정 (MQA · FQA 공용)
//   역할은 대상에서 한 번 정한다(모든 환경 공통) — 환경마다 역할 이름을 따로 쓰면 오타로 갈라진다.
//   계정은 환경마다 역할별로 채운다. 한 역할에 계정이 여럿이면 동시에 도는 실행(단말 · 워커)이 서로 다른 계정을 쓴다.
//   로그인은 '흐름'이므로 케이스가 수행하고, 환경은 '누구로' 만 제공한다. 어느 역할로 돌지는 실행 계획이 스위트마다 고른다.
// ============================================================
import { useState } from "react";
import { X } from "lucide-react";
import { Card, Input } from "./ui.jsx";

export function AcctPoolCard({ roles, accts, onAccts, onAddRole, onDelRole, envName, prod, secretInput, pwHint }) {
  const [nr, setNr] = useState("");
  const list = accts || [];
  const add = () => { const r = nr.trim(); if (!r) return; if (onAddRole(r) !== false) setNr(""); };
  const upd = (i, patch) => onAccts(list.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <Card className="space-y-3 p-4">
      <div className="text-sm font-semibold text-slate-800">테스트 계정</div>
      <div className="rounded-lg bg-slate-50 p-2.5">
        <div className="mb-1.5 text-xs text-slate-500">역할 <span className="text-slate-400">· 모든 환경 공통</span></div>
        <div className="flex flex-wrap items-center gap-1.5">
          {roles.map((r) => <span key={r} className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-0.5 text-xs text-slate-700">{r}<button onClick={() => onDelRole(r)} className="text-slate-400 hover:text-red-600" title="역할 삭제"><X size={11} /></button></span>)}
          <div className="w-28"><Input value={nr} onChange={(e) => setNr(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }} placeholder="+ 역할" className="py-1 text-xs" /></div>
        </div>
      </div>
      <div className="space-y-2">
        <div className="text-xs text-slate-500">{envName} 환경의 계정</div>
        {roles.map((r) => { const rows = list.map((a, i) => ({ a, i })).filter((x) => x.a.role === r); return (
          <div key={r} className="rounded-lg border border-slate-200 px-2.5 py-2">
            <div className="mb-1 flex items-center justify-between"><span className="text-xs font-semibold text-slate-700">{r}</span><button onClick={() => onAccts([...list, { role: r, acct: "", secretRef: "" }])} className="text-xs text-sky-600">+ 계정</button></div>
            {rows.map(({ a, i }) => (
              <div key={i} className="mt-1 flex items-center gap-2">
                <div className="w-28 shrink-0"><Input value={a.acct || ""} onChange={(e) => upd(i, { acct: e.target.value })} placeholder="계정 ID" className="font-mono text-xs" /></div>
                <div className="min-w-0 flex-1">{secretInput(a.secretRef, (val) => upd(i, { secretRef: val }), pwHint || "${stg_test_pw}")}</div>
                <button onClick={() => onAccts(list.filter((_, j) => j !== i))} className="shrink-0 text-slate-500 hover:text-red-600" title="계정 삭제"><X size={12} /></button>
              </div>
            ))}
            {!rows.length && <div className="text-xs text-amber-700">이 환경에 계정이 없습니다 — 이 역할로 도는 스위트는 이 환경에서 실행할 수 없습니다</div>}
          </div>
        ); })}
        {!roles.length && <div className="px-1 py-2 text-xs text-slate-500">역할을 먼저 추가하세요 (예: 일반 사용자 · 관리자)</div>}
      </div>
      <div className="text-xs text-slate-500">실행 계획이 스위트마다 고른 <span className="text-slate-700">계정 역할</span>의 계정이 <span className="font-mono text-sky-600">{"${계정 ID}"}</span>·<span className="font-mono text-sky-600">{"${계정 비밀번호}"}</span>로 주입됩니다. 한 역할에 계정이 여럿이면 동시에 도는 실행이 나눠 씁니다.{prod && " 운영 환경은 테스트 전용(합성) 계정만 쓰세요."}</div>
    </Card>
  );
}

/* 역할 목록 — 대상의 roles. 예전 데이터(목록 없음)는 환경 계정의 역할에서 모은다 */
export const rolesOfSys = (sys) => (sys ? (sys.roles || [...new Set((sys.envs || []).flatMap((e) => (e.accts || []).map((a) => a.role)).filter(Boolean))]) : []);
