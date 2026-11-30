"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Bot,
  Camera,
  Check,
  Flame,
  MapPin,
  Play,
  Smartphone,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import { SplatGameView } from "@/components/games/splat3d/SplatGameView";
import { isValidSplatMapId, SPLAT_MAPS } from "@/games/splat3d/arena";
import { DEFAULT_SPLAT_MAP_ID, SPLAT_MAP_ORDER, type SplatMapId } from "@/games/splat3d/types";

const CALLSIGN_KEY = "jma3a_splat_callsign_v1";

const MAP_ICONS: Record<SplatMapId, string> = {
  casablanca_streets: "🏙️",
  grand_souk_district: "🍲",
  medina_courtyard: "🕌",
};

function PaintballLauncherInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [playingSolo, setPlayingSolo] = useState(false);
  const [selectedMapId, setSelectedMapId] = useState<SplatMapId>(DEFAULT_SPLAT_MAP_ID);
  const [nickname, setNickname] = useState("البطل");
  const [joinCode, setJoinCode] = useState("");
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CALLSIGN_KEY);
      if (saved && saved.trim()) setNickname(saved.trim());
    } catch {}
    const mapParam = searchParams.get("map");
    if (isValidSplatMapId(mapParam)) {
      setSelectedMapId(mapParam);
    }
    if (searchParams.get("play") === "solo") {
      setPlayingSolo(true);
    }
  }, [searchParams]);

  const saveNickname = (val: string) => {
    setNickname(val);
    try {
      window.localStorage.setItem(CALLSIGN_KEY, val);
    } catch {}
  };

  const handleStartSolo = () => {
    setErrorMsg("");
    setPlayingSolo(true);
  };

  const handleCreateSquadRoom = async () => {
    if (creatingRoom) return;
    setCreatingRoom(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hostNickname: nickname.trim() || "قائد الصباغة",
          gameId: "carbon3d",
          mode: "MULTI_PHONE",
          locale: "darija",
          avatarSeed: "avatar_" + Math.floor(Math.random() * 8 + 1),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.roomCode) {
        setErrorMsg(data.error || "تعذر إنشاء الغرفة. عاود حاول.");
        setCreatingRoom(false);
        return;
      }
      // Persist selected arena map on the room right away before redirecting
      try {
        await fetch(`/api/rooms/${data.roomCode}/settings`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            gameSettings: { mapId: selectedMapId },
          }),
        });
      } catch {}
      router.push(`/room/${data.roomCode}`);
    } catch {
      setErrorMsg("خطأ فالشبكة. تأكد من الاتصال وعاود حاول.");
      setCreatingRoom(false);
    }
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = joinCode.trim().toUpperCase();
    if (!clean) return;
    router.push(`/join/${clean}`);
  };

  const selectedMap = SPLAT_MAPS[selectedMapId] ?? SPLAT_MAPS[DEFAULT_SPLAT_MAP_ID];

  if (playingSolo) {
    return (
      <SplatGameView
        mode="solo"
        localPlayerId="solo_player_1"
        localPlayerName={nickname.trim() || "البطل"}
        settings={{ mapId: selectedMapId }}
        onExit={() => setPlayingSolo(false)}
      />
    );
  }

  return (
    <div
      dir="rtl"
      className="relative min-h-[100dvh] w-full overflow-x-hidden bg-gradient-to-b from-[#141033] via-[#1c1130] to-[#0b0e1c] text-slate-100 flex flex-col"
    >
      {/* Neon Sunset Ambient Glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 right-1/4 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/4 h-80 w-80 rounded-full bg-rose-500/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 left-4 h-56 w-56 rounded-full bg-amber-400/15 blur-3xl"
      />

      {/* Top Safe-Area Bar */}
      <header className="relative z-10 w-full max-w-4xl mx-auto px-3.5 sm:px-6 pt-[max(1rem,env(safe-area-inset-top))] flex items-center justify-between gap-2">
        <Link
          href="/"
          className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 border border-white/15 text-xs font-bold text-slate-200 transition-all shrink-0"
        >
          <ArrowRight className="w-4 h-4 text-amber-300" />
          <span>الرجوع لـ JMA3A</span>
        </Link>

        <div
          dir="ltr"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-[10px] sm:text-[11px] font-black truncate"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span className="truncate">60 FPS • 3P / 1P • MOBILE</span>
        </div>
      </header>

      {/* Main Hero & Launch Cards */}
      <main className="relative z-10 flex-1 w-full max-w-3xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 pb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col items-center justify-center text-center">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-400/15 border border-amber-300/40 text-amber-200 text-[11px] sm:text-xs font-black mb-3">
          <Flame className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span>Splat 3D: صباغة المدينة • تحكم لمس احترافي</span>
        </div>

        <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white mb-2.5 leading-tight">
          سبلات 3D:{" "}
          <span className="text-transparent bg-clip-text bg-gradient-to-l from-cyan-300 via-amber-300 to-rose-400">
            صباغة المدينة 🎨🔥
          </span>
        </h1>

        <p className="text-xs sm:text-base text-slate-300 max-w-xl mb-4 sm:mb-6 leading-relaxed px-1">
          معركة الصباغة المغربية بـ 60 FPS! اكتشف شوارع وأزقة الدار البيضاء العملاقة، 10 عمارات
          مفتوحة بـ 3 طوابق، أسطح قناصة ومخابئ سرية مع صحابك أو ضد البوتات!
        </p>

        {/* Feature Pills */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 mb-4 sm:mb-6 text-[11px] sm:text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-cyan-400/35 text-cyan-200">
            <Smartphone className="w-3.5 h-3.5" /> تصويب أثناء الإطلاق
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-sky-400/35 text-sky-200">
            <Camera className="w-3.5 h-3.5" /> منظور 3P و 1P
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-amber-400/35 text-amber-200">
            <Bot className="w-3.5 h-3.5" /> بوتات 3v3 ذكية
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-rose-400/35 text-rose-200">
            <Zap className="w-3.5 h-3.5" /> 3 أسلحة + قنبلة
          </span>
        </div>

        {/* Main Card */}
        <div className="w-full max-w-2xl rounded-3xl bg-[#0e1326]/85 backdrop-blur-xl border border-white/15 p-4 sm:p-6 shadow-2xl space-y-4">
          {/* Nickname */}
          <div className="text-right">
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              سميتك فالمعركة (Callsign):
            </label>
            <input
              type="text"
              value={nickname}
              onChange={(e) => saveNickname(e.target.value)}
              maxLength={20}
              placeholder="مثال: سفيان، أمين، سارة..."
              className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-white/5 border border-white/15 text-white text-base sm:text-sm font-bold placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
          </div>

          {/* Stylish Arena Map Selector */}
          <div className="text-right">
            <div className="flex items-center justify-between gap-2 mb-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-black text-slate-200">
                <MapPin className="w-3.5 h-3.5 text-amber-300" />
                <span>اختر الخريطة (Select Arena):</span>
              </label>
              <span
                dir="ltr"
                className="text-[11px] font-black text-cyan-300 bg-cyan-500/10 border border-cyan-400/30 rounded-full px-2.5 py-0.5"
              >
                {selectedMap.sizeLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" role="radiogroup" aria-label="اختر الخريطة">
              {SPLAT_MAP_ORDER.map((id) => {
                const map = SPLAT_MAPS[id];
                const isSelected = selectedMapId === id;
                const isMegaCasa = id === "casablanca_streets";
                const isBigSouk = id === "grand_souk_district";
                const icon = MAP_ICONS[id] ?? "🗺️";
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    data-map-id={id}
                    onClick={() => setSelectedMapId(id)}
                    className={`relative text-right rounded-2xl p-3.5 border transition-all active:scale-[0.985] flex flex-col justify-between gap-2 overflow-hidden ${
                      isMegaCasa ? "sm:col-span-2" : ""
                    } ${
                      isSelected
                        ? isMegaCasa
                          ? "bg-gradient-to-br from-rose-500/25 via-amber-500/20 to-cyan-500/20 border-amber-300/90 shadow-[0_0_28px_rgba(251,191,36,0.28)]"
                          : isBigSouk
                          ? "bg-gradient-to-br from-amber-500/20 via-orange-500/15 to-cyan-500/15 border-amber-300/80 shadow-[0_0_22px_rgba(251,191,36,0.2)]"
                          : "bg-gradient-to-br from-cyan-500/20 via-sky-500/10 to-indigo-500/15 border-cyan-300/80 shadow-[0_0_20px_rgba(0,242,254,0.2)]"
                        : "bg-white/[0.04] border-white/12 hover:bg-white/[0.07] hover:border-white/25"
                    }`}
                  >
                    {/* Top Row: Fun Badge + Size + Checkmark */}
                    <div className="flex items-center justify-between gap-1.5 w-full">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                          isMegaCasa
                            ? "bg-gradient-to-r from-rose-500 via-amber-400 to-yellow-300 text-slate-950 shadow-sm"
                            : isBigSouk
                            ? "bg-gradient-to-r from-amber-400 via-orange-400 to-rose-500 text-slate-950 shadow-sm"
                            : "bg-cyan-500/20 border border-cyan-400/40 text-cyan-200"
                        }`}
                      >
                        {map.badgeAr ?? (isMegaCasa ? "الأضخم 🔥 كازا" : isBigSouk ? "جديد 🔥 خريطة كبيرة" : "كلاسيك ⚡")}
                      </span>

                      <div className="flex items-center gap-1.5" dir="ltr">
                        <span className="text-[10px] font-mono font-black text-slate-200 bg-black/40 px-2 py-0.5 rounded-full border border-white/15">
                          {map.sizeLabel}
                        </span>
                        {isSelected && (
                          <span className="w-5 h-5 rounded-full bg-cyan-400 text-slate-950 flex items-center justify-center shrink-0">
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Titles & Tagline */}
                    <div>
                      <div className={`${isMegaCasa ? "text-base sm:text-lg" : "text-sm sm:text-[15px]"} font-black text-white leading-snug`}>
                        {icon} {map.nameAr}
                      </div>
                      <div className="text-[10px] font-bold text-slate-400 tracking-wide" dir="ltr">
                        {map.nameEn}
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed mt-1 line-clamp-2">
                        {map.taglineAr}
                      </p>
                    </div>

                    {/* Highlights Chips */}
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {map.featuresAr.slice(0, isMegaCasa ? 4 : 3).map((feat) => (
                        <span
                          key={feat}
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border ${
                            isSelected
                              ? "bg-black/35 border-white/20 text-slate-100"
                              : "bg-black/25 border-white/10 text-slate-300"
                          }`}
                        >
                          {feat}
                        </span>
                      ))}
                      {map.bouncePads.length > 0 && (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-amber-400/15 border border-amber-300/35 text-amber-200">
                          🧞 {map.bouncePads.length} بساط قفز
                        </span>
                      )}
                      {isMegaCasa && (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-cyan-400/15 border border-cyan-300/35 text-cyan-200">
                          📍 {map.zones.length} منطقة
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 1-Click Instant Solo Launch */}
          <button
            type="button"
            onClick={handleStartSolo}
            className="w-full min-h-[54px] py-3.5 px-5 rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-400 to-amber-300 text-slate-950 font-black text-sm sm:text-base shadow-xl shadow-cyan-500/25 hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2.5"
          >
            <Play className="w-5 h-5 fill-slate-950 shrink-0" />
            <span>
              العب دابا فـ {selectedMap.nameAr} (Solo 3v3) ⚡
            </span>
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
            {/* Create Squad Room */}
            <button
              type="button"
              onClick={handleCreateSquadRoom}
              disabled={creatingRoom}
              className="w-full min-h-[50px] py-3 px-4 rounded-2xl bg-gradient-to-r from-rose-500 to-orange-500 text-white font-black text-sm shadow-lg shadow-rose-500/20 hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>{creatingRoom ? "جاري الإنشاء..." : "غرفة مع الصحاب (1–8)"}</span>
            </button>

            {/* Join Room by Code */}
            <form onSubmit={handleJoinRoom} className="flex gap-2 w-full min-w-0">
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="كود الغرفة..."
                maxLength={10}
                dir="ltr"
                className="flex-1 min-w-0 min-h-[50px] px-3 py-3 rounded-2xl bg-white/5 border border-white/15 text-white text-base sm:text-xs font-mono font-black tracking-wider text-center placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
              <button
                type="submit"
                className="min-h-[50px] min-w-[68px] px-4 py-3 rounded-2xl bg-white/10 hover:bg-white/15 active:scale-95 border border-white/15 text-white font-black text-xs shrink-0 transition-all"
              >
                دخول
              </button>
            </form>
          </div>

          {errorMsg && (
            <p className="text-xs font-bold text-rose-300 bg-rose-500/15 border border-rose-500/35 rounded-xl py-2.5 px-3">
              {errorMsg}
            </p>
          )}
        </div>
      </main>
    </div>
  );
}

export default function PaintballPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] bg-[#0d0b1e] flex items-center justify-center text-cyan-300 font-black">
          جاري تحميل سبلات 3D...
        </div>
      }
    >
      <PaintballLauncherInner />
    </Suspense>
  );
}
