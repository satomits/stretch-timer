// Before: import React, { useEffect, useMemo, useRef, useState } from "react";
import { useEffect, useMemo, useRef, useState } from "react";

/**
 * 修正内容（デバッグ対応）
 * - 依存未定義エラー（buildSteps / PRESET / useBeep が未定義）を解消
 * - 非モジュール環境での `import.meta` 使用を排除
 * - Wake Lock（画面消灯防止）を内蔵（再生中のみ）
 * - 休憩中は「次のメニュー」をプレビュー表示
 * - 予鈴（残り5秒）/ 開始ゴング / ステップ終了チャイムを実装
 * - 簡易ランタイム自己テスト（throwしない）を追加
 */

// ===== WebAudio ビープ =====
function useBeep() {
  const audioCtxRef = useRef<AudioContext | null>(null);
  const [muted, setMuted] = useState(false);
  const ensureCtx = () => {
    if (!audioCtxRef.current) {
      const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (Ctx) audioCtxRef.current = new Ctx();
    }
    return audioCtxRef.current;
  };
  const beep = (freq = 880, ms = 180) => {
    if (muted) return;
    const ctx = ensureCtx();
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    o.connect(g);
    g.connect(ctx.destination);
    const now = ctx.currentTime;
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.3, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + ms / 1000);
    o.start(now);
    o.stop(now + ms / 1000);
  };
  const chime = () => { // ステップ終了時
    beep(660, 120);
    setTimeout(() => beep(990, 160), 130);
  };
  const finish = () => { // 全体終了
    beep(523, 150);
    setTimeout(() => beep(659, 150), 160);
    setTimeout(() => beep(783, 260), 340);
  };
  const gong = () => { // 開始ゴング
    beep(220, 220);
    setTimeout(() => beep(330, 180), 240);
  };
  const prebell = () => { // 残り5秒
    beep(880, 120);
  };
  return { beep, chime, finish, gong, prebell, muted, setMuted };
}

// ===== Wake Lock（画面消灯防止：Safari 16.4+ 等） =====
function useWakeLock(active: boolean) {
  useEffect(() => {
    let wakeLock: any = null;
    let canceled = false;
    const request = async () => {
      try {
        const wl: any = (navigator as any).wakeLock;
        if (!active || !wl || document.visibilityState !== 'visible') return;
        wakeLock = await wl.request('screen');
        if (canceled) {
          try { await wakeLock?.release?.(); } catch {}
          wakeLock = null;
        }
      } catch {
        // 非対応環境は無視
      }
    };
    request();
    const onVis = () => { if (active) request(); };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      canceled = true;
      document.removeEventListener('visibilitychange', onVis);
      try { wakeLock?.release?.(); } catch {}
      wakeLock = null;
    };
  }, [active]);
}

// ===== メニュー定義（サンプル）。/public/images/*.png を用意し、増減可 =====
const PRESET: { name: string; src: string }[] = [
 { name: "背中ほぐし体操パート1", src: "/images/01.png" },
  { name: "背中ほぐし体操パート2", src: "/images/02.png" },
  { name: "背中そらし体操", src: "/images/03.png" },
  { name: "うつぶせ右足上げ体操", src: "/images/04.png" },
  { name: "うつぶせ左足上げ体操", src: "/images/04.png" },
  { name: "寝バンザイ体操", src: "/images/05.png" },
  { name: "あお向け右足上げ体操", src: "/images/06.png" },
  { name: "あお向け左足上げ体操", src: "/images/06.png" },
  { name: "お尻リフトアップ体操", src: "/images/07.png" },
  { name: "あお向け腕広げ体操（右）", src: "/images/08.png" },
  { name: "あお向け腕広げ体操（左）", src: "/images/08.png" },
  { name: "椅子で背中伸ばし体操", src: "/images/09.png" },
  { name: "椅子でおなか伸ばし体操", src: "/images/10.png" },
  { name: "椅子で体ひねり体操", src: "/images/11.png" },
  { name: "壁ピタ背筋伸ばし体操", src: "/images/12.png" },
  { name: "かかと突き出し体操（右）", src: "/images/13.png" },
  { name: "かかと突き出し体操（左）", src: "/images/13.png" },
  { name: "立って体ひねり体操", src: "/images/14.png" },
  ];

// ===== 型 =====
export type Step = { kind: "work" | "rest"; name: string; duration: number; image?: string };

// ===== ステップ生成（最後に休憩を置かない） =====
export function buildSteps(items: { name: string; src: string }[]): Step[] {
  const steps: Step[] = [];
  items.forEach((item, i) => {
    steps.push({ kind: "work", name: item.name, duration: 60, image: item.src });
    if (i !== items.length - 1) steps.push({ kind: "rest", name: "休憩", duration: 10 });
  });
  return steps;
}

// ===== ユーティリティ =====
const fmt = (sec: number) => {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
};
const pct = (remain: number, total: number) => Math.max(0, Math.min(100, Math.round(((total - remain) / total) * 100)));

// ===== 簡易ランタイム自己テスト（非破壊） =====
(function __devTestsSafe() {
  try {
    // 1) 2アイテム → [work, rest, work]
    const a = buildSteps([{ name: 'A', src: '/a.png' }, { name: 'B', src: '/b.png' }]);
    console.assert(a.length === 3 && a[0].kind === 'work' && a[1].kind === 'rest' && a[2].kind === 'work', 'shape a');
    console.assert(a[0].image === '/a.png' && a[2].image === '/b.png', 'image map a');
    // 2) 3アイテム → [work,rest,work,rest,work]（終端restなし）
    const b = buildSteps([{ name: 'A', src: '/a.png' }, { name: 'B', src: '/b.png' }, { name: 'C', src: '/c.png' }]);
    console.assert(b.length === 5 && b[4].kind === 'work', 'no trailing rest');
    // 3) 1アイテム → [work]
    const c = buildSteps([{ name: 'Solo', src: '/s.png' }]);
    console.assert(c.length === 1 && c[0].kind === 'work', 'single item');
  } catch (e) {
    console.warn('self tests failed', e);
  }
})();

// ===== メインコンポーネント =====
export default function StretchTimerApp() {
  const steps = useMemo(() => buildSteps(PRESET), []);
  const [idx, setIdx] = useState(0);
  const [running, setRunning] = useState(false);
  const [targetTs, setTargetTs] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(steps[0]?.duration ?? 60);
  const { chime, finish, gong, prebell, muted, setMuted } = useBeep();
  const [prebellFired, setPrebellFired] = useState(false);

  // 画面消灯防止（再生中のみ）
  useWakeLock(running);

  const current = steps[idx];
  const nextWork = useMemo(() => {
    for (let i = idx + 1; i < steps.length; i++) if (steps[i].kind === 'work') return steps[i];
    return null;
  }, [idx, steps]);

  // ステップ切替時などに残り時間を整える
  useEffect(() => {
    if (!running) setRemaining(steps[idx]?.duration ?? 0);
    setPrebellFired(false);
  }, [idx, steps, running]);

  // 高精度タイマー（RAF）
  useEffect(() => {
    if (!running) return;
    let raf: number;
    const tick = () => {
      const now = Date.now();
      if (targetTs) {
        const rem = Math.max(0, (targetTs - now) / 1000);
        setRemaining(rem);
        if (current?.kind === 'work' && !prebellFired && rem <= 5 && rem > 0.01) {
          prebell();
          setPrebellFired(true);
        }
        if (rem <= 0.01) { advance(); return; }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, targetTs, idx, steps, prebellFired, current, prebell]);

  const startOrResume = () => {
    if (running) return;
    const t = Date.now() + remaining * 1000;
    setTargetTs(t);
    setRunning(true);
    if (current?.kind === 'work' && Math.abs(remaining - current.duration) < 0.5) {
      gong();
    }
  };

  const pause = () => {
    if (!running) return;
    setRunning(false);
    setTargetTs(null);
  };

  const reset = () => {
    setRunning(false);
    setIdx(0);
    setRemaining(steps[0]?.duration ?? 60);
    setTargetTs(null);
  };

  const advance = () => {
    const isLast = idx >= steps.length - 1;
    if (current?.kind === 'work') chime();
    if (isLast) {
      finish();
      setRunning(false);
      setTargetTs(null);
      setRemaining(0);
      return;
    }
    const next = idx + 1;
    setIdx(next);
    const dur = steps[next].duration;
    const now = Date.now();
    setTargetTs(now + dur * 1000);
    setRemaining(dur);
    setRunning(true);
    setPrebellFired(false);
    if (steps[next].kind === 'work') { gong(); }
  };

  const totalWorkCount = PRESET.length;
  const currentWorkIndex = useMemo(() => steps.slice(0, idx + 1).filter(s => s.kind === 'work').length, [idx, steps]);
  const totalSeconds = steps.reduce((s, st) => s + st.duration, 0);
  const elapsedSeconds = useMemo(() => steps.slice(0, idx).reduce((sum, st) => sum + st.duration, 0) + ((steps[idx]?.duration || 0) - remaining), [idx, remaining, steps]);
  const remainingTotal = Math.max(0, totalSeconds - elapsedSeconds);

  return (
    <div className="min-h-screen w-full bg-gray-50 text-gray-900">
      <div className="mx-auto max-w-5xl px-4 py-6">
        <header className="flex items-center justify-between gap-4">
          <h1 className="text-2xl md:text-3xl font-bold">ストレッチ・ワークアウトタイマー</h1>
          <div className="flex items-center gap-2">
            <button onClick={() => setMuted(m => !m)} className={`px-3 py-1.5 rounded-2xl shadow ${muted ? "bg-gray-300" : "bg-emerald-500 text-white"}`}>{muted ? "ミュート" : "音あり"}</button>
            <button onClick={reset} className="px-3 py-1.5 rounded-2xl shadow bg-gray-200">リセット</button>
          </div>
        </header>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* 左：現在ステップ */}
          <div className="rounded-2xl bg-white shadow p-5 flex flex-col gap-4">
            <div className="text-sm text-gray-500">現在のステップ</div>
            <div className="flex items-center justify-between">
              <div className="text-xl font-semibold">{current?.kind === 'work' ? current?.name : `休憩（${current?.duration}秒）`}</div>
              <div className="text-sm text-gray-500">{currentWorkIndex}/{totalWorkCount} 種目</div>
            </div>

            <div className="aspect-video w-full rounded-xl bg-gray-100 overflow-hidden flex items-center justify-center">
              {current?.kind === 'work' && current.image ? (
                <img src={current.image} alt={current.name} className="w-full h-full object-contain" />
              ) : (
                <div className="p-4 text-center">
                  <div className="text-sm text-gray-500 mb-2">休憩中… 次のメニュー</div>
                  {nextWork ? (
                    <div className="flex flex-col items-center gap-2">
                      {nextWork.image && (
                        <img src={nextWork.image} alt={nextWork.name} className="max-h-48 object-contain" />
                      )}
                      <div className="text-base font-medium text-gray-800">{nextWork.name}</div>
                    </div>
                  ) : (
                    <div className="text-gray-500">次のメニューはありません</div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-baseline justify-between">
              <div className="text-6xl md:text-7xl font-bold tabular-nums">{fmt(remaining)}</div>
              <div className="text-sm text-gray-600 text-right">合計 残り {fmt(remainingTotal)}<br />経過 {fmt(elapsedSeconds)} / 合計 {fmt(totalSeconds)}</div>
            </div>

            <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-500" style={{ width: `${pct(remaining, current?.duration || 1)}%` }} />
            </div>

            <div className="flex gap-2 mt-2">
              {!running ? (
                <button onClick={startOrResume} className="flex-1 px-4 py-3 rounded-2xl bg-emerald-600 text-white font-semibold shadow">スタート</button>
              ) : (
                <button onClick={pause} className="flex-1 px-4 py-3 rounded-2xl bg-amber-500 text-white font-semibold shadow">一時停止</button>
              )}
              <button onClick={() => { const prev = Math.max(0, idx - 1); setIdx(prev); setRunning(false); setTargetTs(null); setRemaining(steps[prev].duration); }} className="px-4 py-3 rounded-2xl bg-gray-200 font-semibold shadow">戻る</button>
              <button onClick={advance} className="px-4 py-3 rounded-2xl bg-gray-200 font-semibold shadow">次へ</button>
            </div>
          </div>

          {/* 右：固定メニュー一覧 */}
          <div className="rounded-2xl bg-white shadow p-5">
            <div className="text-lg font-semibold mb-3">メニュー（固定）</div>
            <div className="max-h-[60vh] overflow-auto divide-y">
              {PRESET.map((item, i) => {
                const stepIndex = i * 2; // work ステップは偶数インデックス
                return (
                  <div key={i} className={`py-3 flex items-center gap-3 ${idx === stepIndex ? 'bg-emerald-50' : ''}`}>
                    <button onClick={() => { setIdx(stepIndex); setRunning(false); setTargetTs(null); setRemaining(steps[stepIndex].duration); }} className="shrink-0 w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 font-bold" title="この種目へジャンプ">{i + 1}</button>
                    <div className="flex-1">
                      <div className="font-medium">{item.name}</div>
                      <div className="text-xs text-gray-500">1分 / 画像 {item.src ? 'あり' : 'なし'}</div>
                    </div>
                    <div className="w-16 h-10 rounded overflow-hidden bg-gray-100">
                      <img src={item.src} alt={item.name} className="w-full h-full object-cover" />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-4 text-sm text-gray-600">画像は public/images に配置。ファイル名変更時は PRESET の src も合わせてください。</div>
          </div>
        </div>
      </div>
    </div>
  );
}
