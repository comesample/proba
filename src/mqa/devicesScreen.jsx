// ============================================================
// MQA 테스트 기기 — 러너 · 연결된 단말 · 자동 점검 · 사전 준비
//   대상·환경과 같은 배치: 좌 러너 목록 / 우 헤더 + 카드
//   대상·환경 = "무엇을 테스트하나"(앱 · 환경) / 테스트 기기 = "어디서 돌리나"(러너 · 단말)
//   실행 경로는 러너 하나 — 서버 에뮬레이터 · 클라우드 기기팜은 MVP 범위 밖
// ============================================================
import { useState, useEffect, useRef } from "react";
import { Plus, X, RefreshCw, Smartphone, Monitor, CheckCircle2, XCircle, AlertTriangle, Copy, Download, KeyRound, Trash2, ChevronDown, Circle, Pencil, Check } from "lucide-react";
import { Card, Badge, Btn, Field, Input, Modal, Toast, useToast, PageToolbar, SEL_CARD, SEL_IDLE } from "../common/ui.jsx";
import { useApp } from "../common/context.js";
import { runnerState, devState, DEV_K, osName, RUNNER_CHECKS, DEVICE_CHECKS, PREREQ, TIERS, perfCaps } from "./devices.js";
import { MockBtn } from "./workPickers.jsx";
import { Select } from "../common/ui.jsx";

const RS_K = { "연결됨": "pass", "오프라인": "draft", "설치 대기": "warn" };
const stamp = () => { const d = new Date(); const p = (n) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()); };
const newToken = () => "prt_" + Array.from({ length: 28 }, () => "abcdefghijkmnpqrstuvwxyz23456789"[Math.floor(Math.random() * 31)]).join("");
const CheckIcon = ({ v }) => (v === true ? <CheckCircle2 size={14} className="text-emerald-600" /> : v === false ? <XCircle size={14} className="text-red-600" /> : <Circle size={14} className="text-slate-300" />);

function Prereq({ open: initOpen }) {
  const [open, setOpen] = useState(!!initOpen);
  return (
    <Card className="overflow-hidden">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-4 py-3 text-left">
        <span className="text-sm font-semibold text-slate-800">사전 준비</span><span className="text-xs text-slate-500">러너 설치 전에 확인하세요</span>
        <ChevronDown size={14} className={"ml-auto text-slate-500 " + (open ? "rotate-180" : "")} />
      </button>
      {open && (
        <div className="space-y-3 border-t border-slate-200 px-4 py-3">
          <div className="grid grid-cols-4 gap-3">
            {PREREQ.map((g) => (
              <div key={g.g}>
                <div className="mb-1.5 text-xs font-semibold text-slate-600">{g.g}</div>
                <ul className="space-y-1">{g.items.map((it) => <li key={it} className="flex gap-1.5 text-xs text-slate-600"><span className="text-slate-400">·</span>{it}</li>)}</ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

export function MqaDevicesScreen() {
  const { mqaRunners: runners = [], addMqaRunner, updateMqaRunner, removeMqaRunner, updateMqaDevice, currentUser, mqaPlans = [] } = useApp();
  const [msg, flash] = useToast();
  const [sel, setSel] = useState(0);
  const [modal, setModal] = useState(null);       // { step: "name"|"token", name, token, reissue }
  const [checking, setChecking] = useState(false);
  const [devBusy, setDevBusy] = useState({});     // 단말별 '다시 확인' 진행 중
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const r = runners[sel] || runners[0] || null;
  const rs = r ? runnerState(r) : null;
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));

  const openAdd = () => setModal({ step: "name", name: "", token: "" });
  const issue = () => {
    const name = (modal.name || "").trim();
    if (!name) { flash("러너 이름을 입력하세요"); return; }
    if (runners.some((x) => x.name === name)) { flash("같은 이름의 러너가 이미 있습니다"); return; }
    const token = newToken();
    addMqaRunner({ id: "R-" + Date.now(), name, host: "", os: "", status: "설치 대기", lastSeen: "—", pkg: "", registeredAt: stamp(), registeredBy: currentUser || "—", checks: {}, devices: [] });
    setSel(runners.length);
    setModal({ step: "token", name, token });
  };
  /* 토큰 재발급 — 누르면 먼저 영향을 보여주고, 그래도 [재발급] 을 누를 때만 바꾼다.
     러너를 지우고 새로 만드는 것과 달리 러너 ID 가 유지되어 이 러너를 쓰는 실행 계획 · 예약이 그대로 이어진다.
     작업 중이어도 막지 않는다 — 토큰 유출이 의심되면 바로 끊어야 하므로 '중단됩니다' 로 알린다 */
  const [reConfirm, setReConfirm] = useState(false);
  const reissue = () => setReConfirm(true);
  const doReissue = () => {
    updateMqaRunner(r.id, { status: "설치 대기", lastSeen: "—", checks: {}, devices: [] });
    setReConfirm(false);
    setModal({ step: "token", name: r.name, token: newToken(), reissue: true });
  };
  const del = () => {
    if ((r.devices || []).some((d) => d.busy)) { flash("단말이 작업 중이라 삭제할 수 없습니다"); return; }
    if (!window.confirm(r.name + " 러너를 삭제할까요?\n\n이 PC의 단말을 더 이상 쓸 수 없고, PC에 설치된 러너는 연결이 거부됩니다.")) return;
    removeMqaRunner(r.id); setSel(0); flash(r.name + " 삭제됨");
  };
  /* 러너 점검 — 러너에게 점검을 요청하고 결과를 받는다: 서버 연결 · Appium · 단말 목록 (목업: 러너 항목은 통과)
     단말 하나만 조치한 뒤에는 단말 행의 '다시 확인' 을 쓴다 — 대상이 다르다 */
  const recheck = () => {
    if (rs !== "연결됨") { flash("러너가 연결되어 있지 않아 점검할 수 없습니다"); return; }
    setChecking(true);
    later(() => { updateMqaRunner(r.id, { checks: { server: true, appium: true }, lastSeen: "방금 전" }); setChecking(false); flash("점검 완료"); }, 1000);
  };
  /* 단말 '다시 확인' — 확인 필요 · 점검 실패에서 사용자가 조치한 뒤 누른다 (목업: 허용 → 자동화 준비 순서로 통과) */
  const recheckDevice = (d) => {
    setDevBusy((x) => ({ ...x, [d.id]: true }));
    later(() => {
      if (!d.auth) updateMqaDevice(d.id, { auth: true, helper: null });
      later(() => { updateMqaDevice(d.id, { helper: true }); setDevBusy((x) => ({ ...x, [d.id]: false })); flash(d.model + " 사용 가능"); }, 900);
    }, 800);
  };
  /* (목업) 설치 대기 → 연결 — 실제로는 PC에서 러너를 설치하고 토큰을 입력하면 러너가 먼저 연결해 온다 */
  const simulateConnect = () => {
    updateMqaRunner(r.id, { status: "연결됨", lastSeen: "방금 전", host: "QA-PC-" + String(Date.now()).slice(-3), os: "Windows 11", pkg: "0.1.0", checks: { server: true, appium: true },
      devices: [{ id: "D-" + Date.now(), model: "Galaxy A54", maker: "Samsung", sdk: 34, serial: "R5CW" + String(Date.now()).slice(-6), adb: true, auth: false, helper: null, busy: null, connectedAt: stamp() }] });
    flash(r.name + " 연결됨 — 단말 화면에서 USB 디버깅을 허용하세요");
  };

  /* 러너 추가 · 설치 안내 — 할 일만 순서대로. 토큰은 설치 단계 안에 둔다 */
  const copyToken = () => { try { navigator.clipboard.writeText(modal.token); } catch (e) { /* 미지원 */ } flash("토큰을 복사했습니다"); };
  const Stepn = ({ n, title, children }) => (
    <div className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-semibold text-sky-700">{n}</span><div className="min-w-0 flex-1"><div className="text-sm text-slate-800">{title}</div>{children && <div className="mt-1.5">{children}</div>}</div></div>
  );
  const tokenModal = modal && (
    <Modal title={modal.step === "name" ? "러너 추가" : modal.reissue ? "등록 토큰 재발급 · " + modal.name : "러너 설치 · " + modal.name} onClose={() => setModal(null)}>
      {modal.step === "name" ? (
        <div className="space-y-4">
          <div className="text-sm text-slate-600">단말을 USB로 연결할 PC를 등록합니다.</div>
          <Field label="러너 이름"><Input value={modal.name} autoFocus onChange={(e) => setModal({ ...modal, name: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) issue(); }} placeholder="예: 11층 QA PC" /></Field>
          <div className="flex justify-end gap-2"><Btn onClick={() => setModal(null)}>취소</Btn><Btn kind="primary" onClick={issue}>다음</Btn></div>
        </div>
      ) : (
        <div className="space-y-4">
          {!modal.reissue && <Stepn n={1} title="PC에 러너를 설치합니다"><Btn icon={Download} onClick={() => flash("목업 — 설치 파일 내려받기")}>설치 파일 받기 (Windows)</Btn></Stepn>}
          <Stepn n={modal.reissue ? 1 : 2} title={modal.reissue ? "러너 프로그램에 새 토큰을 입력합니다" : "설치 중 등록 토큰을 입력합니다"}>
            <div className="flex items-center gap-2"><div className="min-w-0 flex-1 truncate rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800">{modal.token}</div><Btn icon={Copy} onClick={copyToken}>복사</Btn></div>
            <div className="mt-1 text-xs text-amber-700">지금 한 번만 보입니다 · 24시간 안에 입력하세요</div>
          </Stepn>
          {!modal.reissue && <Stepn n={3} title="단말을 USB로 연결하고, 단말 화면에서 '허용'을 누릅니다" />}
          <div className="flex items-center justify-between border-t border-slate-200 pt-3"><span className="text-xs text-slate-500">연결되면 이 화면에 상태와 단말이 나타납니다</span><Btn kind="primary" onClick={() => setModal(null)}>닫기</Btn></div>
        </div>
      )}
    </Modal>
  );

  /* 러너 이름 변경 — 언제든 바꿀 수 있다. 계획 · 실행 이력은 ID 로 가리키므로 이름을 바꿔도 끊기지 않는다 */
  const [rename, setRename] = useState(null);
  const saveName = () => {
    const nm = (rename || "").trim();
    if (!nm) { flash("러너 이름을 입력하세요"); return; }
    if (runners.some((x) => x.id !== r.id && x.name === nm)) { flash("같은 이름의 러너가 이미 있습니다"); return; }
    if (nm !== r.name) { updateMqaRunner(r.id, { name: nm }); flash("이름을 바꿨습니다"); }
    setRename(null);
  };

  if (!r) return (
    <div className="space-y-4">
      <PageToolbar desc="러너(단말을 연결할 PC) · 연결된 단말 · 자동 점검" />
      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-3 space-y-3"><Btn kind="primary" icon={Plus} className="w-full" onClick={openAdd}>러너 추가</Btn><div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">등록된 러너가 없습니다.</div></div>
        <div className="col-span-9 space-y-3">
          <Card className="flex flex-col items-center justify-center py-14 text-center">
            <Monitor size={26} className="text-slate-400" />
            <div className="mt-3 text-sm font-medium text-slate-700">단말을 연결할 PC에 러너를 설치하세요</div>
            <div className="mt-1.5 max-w-md text-xs text-slate-500">앱 실행 확인 · AI로 스텝 만들기 · 디버그 실행 · 정식 실행은 모두 러너에 연결된 단말에서 돌아갑니다.</div>
            <div className="mt-4"><Btn kind="primary" icon={Plus} onClick={openAdd}>러너 추가</Btn></div>
          </Card>
          <Prereq open />
        </div>
      </div>
      {tokenModal}
      <Toast msg={msg} />
    </div>
  );

  const devs = r.devices || [];
  /* 이 러너의 단말을 쓰는 예약 계획 — 끄면 안 되는 PC 인지 바로 알 수 있게 */
  const schedOn = (x) => mqaPlans.filter((p) => p.status === "활성" && p.schedule && p.schedule.mode !== "manual" && p.runnerId === x.id && (x.devices || []).some((dv) => (p.devIds || []).includes(dv.id)));
  const usable = devs.filter((d) => devState(r, d) === "사용 가능").length;
  return (
    <div className="space-y-4">
      <PageToolbar desc="러너(단말을 연결할 PC) · 연결된 단말 · 자동 점검" />
      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-3 space-y-3">
          <Btn kind="primary" icon={Plus} className="w-full" onClick={openAdd}>러너 추가</Btn>
          {runners.map((x, i) => {
            const st = runnerState(x); const n = (x.devices || []).length; const ok = (x.devices || []).filter((d) => devState(x, d) === "사용 가능").length;
            return (
              <Card key={x.id} className={"cursor-pointer p-3 " + (sel === i ? SEL_CARD : SEL_IDLE)}>
                <div onClick={() => { setSel(i); setRename(null); }}>
                  <div className="flex items-center justify-between"><span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900"><Monitor size={13} className="text-slate-500" />{x.name}</span><Badge kind={RS_K[st]}>{st}</Badge></div>
                  <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">단말 {n}대{n ? " · 사용 가능 " + ok : ""}</div>
                </div>
              </Card>
            );
          })}
        </div>

        <div className="col-span-9 space-y-3">
          {/* 헤더 — 대상·환경과 같은 배치 */}
          <Card className="space-y-2.5 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">{rename !== null
                ? <><div className="w-56"><Input value={rename} autoFocus onChange={(e) => setRename(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) saveName(); if (e.key === "Escape") setRename(null); }} className="text-base font-semibold" /></div><button onClick={saveName} className="text-sky-600 hover:text-sky-800" title="저장"><Check size={16} /></button><button onClick={() => setRename(null)} className="text-slate-400 hover:text-slate-700" title="취소"><X size={15} /></button></>
                : <><span className="text-base font-semibold text-slate-900">{r.name}</span><button onClick={() => setRename(r.name)} className="text-slate-400 hover:text-sky-600" title="이름 변경"><Pencil size={13} /></button></>}<Badge kind={RS_K[rs]}>{rs}</Badge>{rs === "연결됨" && <span className="text-xs text-slate-500">마지막 신호 {r.lastSeen}</span>}</div>
              <div className="flex items-center gap-2">
                {rs === "설치 대기" && <MockBtn onClick={simulateConnect} title="목업 전용 — 실제로는 PC에서 설치하고 토큰을 입력하면 자동으로 연결됩니다">연결된 것으로 처리</MockBtn>}
                <Btn icon={RefreshCw} onClick={recheck} disabled={checking} title="서버 연결 · Appium · 단말 목록을 다시 확인합니다">{checking ? "점검 중…" : "러너 점검"}</Btn>
                <Btn icon={KeyRound} onClick={reissue}>토큰 재발급</Btn>
                <button onClick={del} className="text-slate-400 hover:text-red-600" title="러너 삭제"><Trash2 size={15} /></button>
              </div>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-200 pt-2.5 text-xs text-slate-500">
              <span>PC <span className="text-slate-700">{r.host || "—"}</span></span><span>OS <span className="text-slate-700">{r.os || "—"}</span></span><span>러너 패키지 <span className="font-mono text-slate-700">{r.pkg || "—"}</span></span><span>등록 {r.registeredBy} · {r.registeredAt}</span>
            </div>
          </Card>

          <div className="text-xs">{schedOn(r).length > 0 && <span className="text-amber-700">· 예약 실행 {schedOn(r).length}건이 이 PC를 씁니다 ({schedOn(r).map((p) => p.name + " · " + (p.schedule.summary || "")).join(", ")}) — PC와 단말을 켜 두세요</span>}</div>
          {rs === "설치 대기" && <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"><AlertTriangle size={14} className="mt-0.5 shrink-0" />아직 러너가 연결되지 않았습니다. PC에 설치 패키지를 설치하고 등록 토큰을 입력하세요. 토큰을 잃어버렸으면 토큰 재발급을 누르세요.</div>}
          {rs === "오프라인" && <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700"><AlertTriangle size={14} className="mt-0.5 shrink-0 text-slate-500" />러너 신호가 끊겼습니다 — PC 전원 · 네트워크 · 러너 실행 여부를 확인하세요. 이 PC의 단말은 쓸 수 없습니다.</div>}

          <div className="grid grid-cols-12 items-start gap-3">
            {/* 연결된 단말 */}
            <Card className="col-span-8 overflow-hidden">
              <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-2"><Smartphone size={15} className="text-sky-600" /><span className="text-sm font-semibold text-slate-800">연결된 단말</span><span className="text-xs text-slate-500">{devs.length}대 · 사용 가능 {usable}</span><span className="ml-auto text-xs text-slate-500">1단말 1작업 — 작업 중인 단말은 다른 작업에 배정되지 않습니다</span></div>
              {devs.length === 0 ? <div className="px-4 py-8 text-center text-xs text-slate-500">{rs === "연결됨" ? "연결된 단말이 없습니다 — USB 케이블 · USB 디버깅을 확인하세요" : "러너가 연결되면 단말이 나타납니다"}</div> : devs.map((d) => {
                const st = devState(r, d);
                const fails = DEVICE_CHECKS.filter((c) => d[c.k] === false || (c.k === "auth" && !d.auth));
                return (
                  <div key={d.id} className="border-b border-slate-200 px-4 py-3 last:border-0">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-7 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-slate-50"><Smartphone size={13} className="text-slate-500" /></div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2"><span className="text-sm font-medium text-slate-800">{d.model}</span><span className="text-xs text-slate-500">{d.maker} · {osName(d.sdk)}</span></div>
                        <div className="flex items-center gap-2 text-xs"><span className="font-mono text-slate-400">{d.serial}</span>
                          {/* 성능 측정용 — 성능 등급은 사람이 정하고, 측정 능력은 러너가 알아낸다 */}
                          <select value={d.tier || ""} onChange={(e) => updateMqaDevice(d.id, { tier: e.target.value })} title="성능 등급 — 성능 측정 계획에서 기기를 고를 때 씁니다" className="rounded border border-slate-200 bg-white px-1 py-0 text-xs text-slate-600"><option value="">등급 없음</option>{TIERS.map((t) => <option key={t}>{t}</option>)}</select>
                          {perfCaps(d).power && <span className="text-emerald-700" title="기기의 전력 측정 칩으로 전력을 잴 수 있습니다">전력 측정 가능</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5" title="인식 · USB 디버깅 허용 · 자동화 준비">{DEVICE_CHECKS.map((c) => <span key={c.k} title={c.label}><CheckIcon v={c.k === "auth" ? !!d.auth : d[c.k]} /></span>)}</div>
                      <Badge kind={DEV_K[st]}>{st}</Badge>
                    </div>
                    {st === "사용 중" && <div className="mt-1.5 pl-10 text-xs text-sky-700">{d.busy}</div>}
                    {(st === "확인 필요" || st === "점검 실패") && (
                      <div className="mt-2 flex items-start justify-between gap-3 rounded-lg bg-amber-50 px-3 py-2 pl-3 text-xs text-amber-800">
                        <span>{(fails[0] || DEVICE_CHECKS[1]).fix}</span>
                        <Btn icon={RefreshCw} onClick={() => recheckDevice(d)} disabled={!!devBusy[d.id]}>{devBusy[d.id] ? "확인 중…" : "다시 확인"}</Btn>
                      </div>
                    )}
                  </div>
                );
              })}
            </Card>

            {/* 자동 점검 */}
            <Card className="col-span-4 space-y-2 p-4">
              <div className="text-sm font-semibold text-slate-800">자동 점검</div>
              <div className="text-xs text-slate-500">러너가 시작할 때와 [러너 점검]을 누를 때 수행합니다.</div>
              {RUNNER_CHECKS.map((c) => { const v = rs === "연결됨" ? r.checks[c.k] : null; return (
                <div key={c.k} className="flex items-start gap-2 text-xs"><span className="mt-0.5"><CheckIcon v={v} /></span><span className="flex-1"><span className="text-slate-700">{c.label}</span>{v === false && <span className="block text-red-600">{c.fix}</span>}</span></div>
              ); })}
              <div className="border-t border-slate-200 pt-2 text-xs text-slate-500">단말별 점검</div>
              {DEVICE_CHECKS.map((c) => { const ok = devs.filter((d) => (c.k === "auth" ? d.auth : d[c.k]) === true).length; return (
                <div key={c.k} className="flex items-center gap-2 text-xs"><span><CheckIcon v={devs.length ? (ok === devs.length ? true : devs.some((d) => (c.k === "auth" ? !d.auth : d[c.k] === false)) ? false : null) : null} /></span><span className="flex-1 text-slate-700">{c.label}</span><span className="text-slate-500">{ok}/{devs.length}</span></div>
              ); })}
            </Card>
          </div>

          <Prereq />
        </div>
      </div>
      {/* 토큰 재발급 확인 — 무엇이 멈추는지 보여준다 */}
      {reConfirm && r && (() => {
        const ps = mqaPlans.filter((p) => p.runnerId === r.id);
        const busyN = (r.devices || []).filter((d) => d.busy).length;
        return (
          <Modal title={"등록 토큰 재발급 · " + r.name} onClose={() => setReConfirm(false)}>
            <div className="space-y-3 text-sm">
              <ul className="space-y-1.5 text-slate-700">
                <li className="flex gap-2"><span className="text-slate-400">·</span>{rs === "설치 대기" ? "지금 토큰은 더 이상 쓸 수 없게 됩니다 — 새 토큰으로 설치하세요" : "지금 연결이 끊기고, PC에서 새 토큰으로 다시 등록해야 다시 쓸 수 있습니다"}</li>
                {ps.length > 0 && <li className="flex gap-2"><span className="text-slate-400">·</span><span>이 러너를 쓰는 실행 계획 <b className="font-medium">{ps.length}건</b> — 다시 등록할 때까지 실행되지 않습니다 <span className="text-slate-500">({ps.map((p) => p.name).join(", ")})</span></span></li>}
                {busyN > 0 && <li className="flex gap-2 text-red-700"><span>·</span>진행 중인 작업 {busyN}건이 중단됩니다</li>}
              </ul>
              <div className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600">쓰는 경우: PC 교체 · 러너 재설치 · 토큰 분실 · 토큰 유출 의심. 러너를 지우고 새로 만드는 것과 달리 실행 계획의 러너 지정은 그대로 유지됩니다.</div>
              <div className="flex justify-end gap-2 pt-1"><Btn onClick={() => setReConfirm(false)}>취소</Btn><Btn kind="danger" icon={KeyRound} onClick={doReissue}>재발급</Btn></div>
            </div>
          </Modal>
        );
      })()}
      {tokenModal}
      <Toast msg={msg} />
    </div>
  );
}
