// ============================================================
// 실행 계획 — 스위트 고르기 + 스위트마다 계정 역할 (MQA · FQA 공용)
//   "누구로(계정 역할)" 는 실행 계획만 정한다 — 스위트 · 케이스는 계정을 모른다.
//   스위트마다 고르는 이유: 한 회귀에 일반 사용자 · VIP · 관리자 흐름이 섞이는 일이 흔하다 (계획을 쪼개지 않게)
//   역할 목록은 대상 앱의 역할(대상·환경에서 한 번 정의). 이 환경에 계정이 없는 역할은 표시한다
//   value: [suiteId...] · roles: { [suiteId]: 역할 | "" (계정 안 씀) }
// ============================================================
export const roleOfSuite = (p, s) => ((p && p.suiteRoles) || {})[s.id] || "";

/* 스위트를 넣을 때 기본 역할 — 계정을 쓰는 케이스가 있으면 계정이 있는 첫 역할, 없으면 '안 씀' */
export const defaultRole = (usesAcct, roles, acctN) => (usesAcct ? roles.find((r) => acctN(r) > 0) || roles[0] || "" : "");

export function SuiteRolePick({ suites, value, roles: map, onChange, appRoles, acctN, envName, usesAcct, countOf }) {
  const ids = value || [], rm = map || {};
  const toggle = (s) => {
    if (ids.includes(s.id)) { const r = { ...rm }; delete r[s.id]; onChange(ids.filter((x) => x !== s.id), r); return; }
    onChange([...ids, s.id], { ...rm, [s.id]: defaultRole(usesAcct(s), appRoles, acctN) });
  };
  return (
    <div className="space-y-1">
      {suites.map((s) => { const on = ids.includes(s.id); const r = rm[s.id] || ""; const missing = on && r && acctN(r) === 0; const need = on && !r && usesAcct(s); return (
        <div key={s.id} className={"flex items-center gap-2 rounded-lg border px-2 py-1 " + (on ? "border-sky-300 bg-sky-50" : "border-slate-200 bg-slate-50")}>
          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-xs">
            <input type="checkbox" checked={on} onChange={() => toggle(s)} className="accent-sky-600" />
            <span className={"truncate " + (on ? "font-medium text-sky-800" : "text-slate-700")}>{s.name}</span>
            <span className="shrink-0 text-slate-500">· {countOf ? countOf(s) : (s.items || []).length}건</span>
          </label>
          {on && <div className="w-44 shrink-0">
            <select value={r} onChange={(e) => onChange(ids, { ...rm, [s.id]: e.target.value })} title="이 스위트를 어느 역할의 계정으로 돌릴지"
              className={"w-full rounded-md border bg-white px-2 py-1 text-xs " + (missing || need ? "border-amber-400 text-amber-800" : "border-slate-300 text-slate-700")}>
              <option value="">계정 안 씀</option>
              {appRoles.map((x) => <option key={x} value={x}>{x}{acctN(x) ? "" : " — " + envName + " 계정 없음"}</option>)}
            </select>
          </div>}
        </div>
      ); })}
      {!suites.length && <div className="rounded-lg border border-dashed border-slate-200 py-3 text-center text-xs text-slate-500">스위트가 없습니다</div>}
    </div>
  );
}
