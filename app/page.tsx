"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { sound } from "@/lib/sound";
import { Hez23DIcon } from "@/components/icons/Hez23DIcon";
import { Qasr3DIcon } from "@/components/icons/Qasr3DIcon";
import { Ronda3DIcon } from "@/components/icons/Ronda3DIcon";
import { Qafila3DIcon } from "@/components/icons/Qafila3DIcon";
import { Simsar3DIcon } from "@/components/icons/Simsar3DIcon";
import { Carbon3DIcon } from "@/components/icons/Carbon3DIcon";
import { DiibCardsIcon } from "@/components/icons/DiibCardsIcon";
import { DibWolfIcon } from "@/components/icons/DibWolfIcon";
import { Dib3DIcon } from "@/components/icons/Dib3DIcon";
import { GhammadaIcon } from "@/components/icons/GhammadaIcon";
import {
  Volume2,
  VolumeX,
  Sparkles,
  Users,
  Clock,
  ChevronLeft,
  Smartphone,
  HelpCircle,
  X,
  Play,
} from "lucide-react";
import { GameId, InteractionMode } from "@/lib/types";

interface GameInfo {
  id: GameId;
  title: string;
  tagline: string;
  description: string;
  players: string;
  duration: string;
  modes: string[];
  icon: React.ReactNode;
  badgeColor: string;
}

const GAMES: GameInfo[] = [
  {
    id: "ronda3d",
    title: "روندا رويال 3D: كارطة القهوة 🃏🫖👑",
    tagline: "تحديث خارق! منظور POV فالقهوة × 6 شخصيات مغربية 3D، شوف فـ عينيه 👀 وطربق الصينية! 🔥",
    description:
      "جلس فالقهوة المغربية بالمنظور الأول POV قدام 6 شخصيات مغربية مضحكة 3D (الحاج المختار، بوشعيب، لالة فاطمة...) كيتفاعلو فالحين! كليكي على وجوههم باش تشوف فـ عينيهم 👀، طرطق الكارطة خلي البراد والأتاي يترعدو، والعب بـ 3 أنماط (الأصيلة، السلاطين ×2، تحدي الإيستي)!",
    players: "1-4 معلمين",
    duration: "6-12 دقيقة",
    modes: ["منظور POV + 6 شخصيات 3D 👀", "طربق الصينية + 3 أنماط 🔥", "1v1 + فرق 2v2 + Solo ⚡"],
    icon: <Ronda3DIcon className="w-14 h-14" />,
    badgeColor: "from-emerald-600/45 to-amber-950/80 border-amber-300/85 text-amber-200",
  },
  {
    id: "hez23d",
    title: "هز 2 الملكية 3D: كارطة الحومة 🃏⚡👑",
    tagline: "تحديث خارق! منظور POV فالقهوة × 6 شخصيات 3D، طربق +2/+4/+6 وطير الطربوش! 🔥🫖",
    description:
      "أشهر لعبة كارطة فالمغرب بالمنظور الأول POV قدام 6 شخصيات مغربية 3D! كليكي على خصمك باش تشوف فـ عينيه 👀، رد عليه +2/+4/+6 خلي طربوشو ونضاضرو يطيرو بالصدمة والصينية تترعد، مع طور «هز 2 ناري 🔥» (+10 قلب الدور و+12 رمية إضافية)!",
    players: "1-4 معلمين",
    duration: "4-8 دقائق",
    modes: ["منظور POV + 6 شخصيات 3D 👀", "صدمة الطربوش + أتاي 🫖", "كلاسيك + هز 2 ناري 🔥"],
    icon: <Hez23DIcon className="w-14 h-14" />,
    badgeColor: "from-amber-600/45 to-emerald-950/80 border-amber-300/85 text-amber-200",
  },
  {
    id: "qasr3d",
    title: "قصر المتاهة 3D: تحدي الجدران 🏰🧱👑",
    tagline: "جديد! لعبة الذكاء والمكر 3D × حط الجدران وسبق لباب القصر! ⚡🧠",
    description:
      "قواعد كتفهمها فـ 3 ثواني: وصل للباب الذهبي فالجهة المقابلة قبل خصمك! حرك البيون ديالك بضغطة وحدة أو سدّ عليه الطريق بجدران الأرز 3D بلا ما تحبسو كلياً، مع مسار هولوغرافي وتحكم سلس بيد وحدة!",
    players: "1-4 أذكياء",
    duration: "5-12 دقيقة",
    modes: ["سهلة الفهم فـ 3 ثواني 🧠", "لعب فردي Solo ⚡", "1v1 + رباعي 4P 🏰"],
    icon: <Qasr3DIcon className="w-14 h-14" />,
    badgeColor: "from-indigo-600/45 to-amber-950/80 border-amber-300/85 text-amber-200",
  },
  {
    id: "qafila3d",
    title: "قافلة الأطلس 3D: إمبراطورية القوافل 🐪🏰👑",
    tagline: "جديد! كاطان المغرب 3D × تجارة حية وبناء قصبات بيد وحدة! ✨🏝️",
    description:
      "استعمر جزيرة الأطلس السداسية 3D! ارمي النرد، احصد الطين والخشب والصوف والقمح والحجر، مدّ طرق القوافل، طوّر الدواوير لقصبات شامخة، تاجر عبر الموانئ ومع صحابك أو البوتات الذكية، واجمع 10 نقط نصر باش تتوّج سلطان القافلة!",
    players: "1-4 قادة",
    duration: "12-20 دقيقة",
    modes: ["مصممة للهاتف بيد وحدة 📱", "لعب فردي Solo ⚡", "تجارة حية + موانئ ⛵"],
    icon: <Qafila3DIcon className="w-14 h-14" />,
    badgeColor: "from-amber-500/45 to-cyan-950/80 border-amber-300/80 text-amber-200",
  },
  {
    id: "simsar3d",
    title: "سمسار رويال 3D: إمبراطورية الهمزة 🎲🏨💸",
    tagline: "جديد! مونوبولي المغرب 3D × تحديات جماعية بيد وحدة فالهاتف! 👑💰",
    description:
      "لوح النرد بيد وحدة فجزيرة المغرب المصغرة 3D! شري شفشاون ومراكش وكازا، بني القهاوي والرياضات وأوطيلات 5 نجوم، دير السطو على الخزنة فـ 9 طواجن، زايد فالدلالة الحية، وتنافس فتحديات جماعية سريعة ديال 20 ثانية!",
    players: "1-6 سماسرية",
    duration: "10-16 دقيقة",
    modes: ["مصممة للهاتف بيد وحدة 📱", "لعب فردي Solo ⚡", "مزاد وسطو وتحديات 🔥"],
    icon: <Simsar3DIcon className="w-14 h-14" />,
    badgeColor: "from-emerald-500/45 to-amber-950/75 border-amber-400/80 text-amber-200",
  },
  {
    id: "diib-cards",
    title: "DIIB CARDS: كوارط الذيب 🃏👑",
    tagline: "جديد! كوارط ملكية + كارطة المانيجر بلا ما يخرج حد من الغرفة! 👑🐺",
    description:
      "مصممة خصيصاً للقعدة الواقعية! الكل كيبقى فالغرفة، واحد كيطلب كارطة المانيجر باش يسيّر الليل، التسكيت 🤐، تايمر الهضرة 🎙️ والتصويت ⚖️، والباقي غير كيشوفو كوارطهم السرية بلا تعقيد تقني!",
    players: "4-20 لاعب",
    duration: "10-25 دقيقة",
    modes: ["كل واحد بتليفونو 📱", "تليفون واحد كيدور 🃏"],
    icon: <DiibCardsIcon className="w-14 h-14" />,
    badgeColor: "from-amber-500/45 to-rose-950/65 border-amber-400/70 text-amber-200",
  },
  {
    id: "carbon3d",
    title: "سبلات 3D: صباغة المدينة 🎨🔥",
    tagline: "جديد! صباغة ثلاثية الأبعاد فـ المدينة المغربية × منظور 3P/1P وبوتات ذكية! 🎯🎨",
    description:
      "معركة صباغة حماسية فـ المدينة المغربية وقت الغروب! بدّل فالحين بين منظور الكتف (3P) والمنظور الأول (1P)، استعمل 3 أسلحة صباغة وقنابل ألوان، وسيطر على البرج المركزي مع صحابك بالويفي أو ضد البوتات الذكية!",
    players: "1-8 لاعبين",
    duration: "3-5 دقائق",
    modes: ["منظور 3P و 1P 🎥", "لعب فردي Solo 3v3 ⚡", "غرف بالويفي (1-8) 🔥"],
    icon: <Carbon3DIcon className="w-14 h-14" />,
    badgeColor: "from-cyan-500/45 to-rose-950/75 border-cyan-400/75 text-cyan-200",
  },
  {
    id: "dib3d",
    title: "الذيب 3D: الدرب المظلم 🐺🔪",
    tagline: "منظور علوي 3D جديد بالفوانيس الدافئة وضباب الجدران! 🏮🌙",
    description:
      "اكتشف المدينة القديمة 3D من الأعلى بفوانيس مراكش والزليج! الجدران كتقطع الرؤية بصح (ما كيبان ليك حد مورا الحيط)، كمّل المهام فـ الفرّان والقهوة، وحضي راسك من الذيب الخائن فـ الزناقي!",
    players: "2-16 لاعب",
    duration: "8-15 دقيقة",
    modes: ["كل واحد بتليفونو 📱"],
    icon: <Dib3DIcon className="w-14 h-14" />,
    badgeColor: "from-rose-600/40 to-purple-950/60 border-rose-400/60 text-rose-200",
  },
  {
    id: "ghammada",
    title: "غمّيضة 3D (Prop Hunt)",
    tagline: "أكشن وتخبية ثلاثية الأبعاد 📦🔨",
    description:
      "تحرّك بالجويستيك فـ الرياض المغربي 3D! تحوّل لطاجين، براد أتاي، أو بوطاغاز وتخبّى وسط الديكور قبل ما يكشفك الصياد بالمطرقة!",
    players: "2-16 لاعب",
    duration: "10-15 دقيقة",
    modes: ["كل واحد بتليفونو 📱"],
    icon: <GhammadaIcon className="w-14 h-14" />,
    badgeColor: "from-amber-500/30 to-emerald-950/50 border-amber-400/50 text-amber-300",
  },
  {
    id: "dib",
    title: "الذيب الكلاسيكي (DIB)",
    tagline: "لعبة الذئب البشري بتليفون واحد أو عدة هواتف 🐺",
    description: "الذيابة كياكلو بالليل، والقرية خاصها تكتاشفهم بالنهار قبل ما يقضيو على كولشي! مثالية حتى بتليفون واحد كيدور.",
    players: "4-18 لاعب",
    duration: "15-30 دقيقة",
    modes: ["كل واحد بتليفونو", "تليفون واحد"],
    icon: <DibWolfIcon className="w-14 h-14" />,
    badgeColor: "from-rose-600/30 to-rose-950/40 border-rose-500/40 text-rose-300",
  },
];

export default function HomePage() {
  const router = useRouter();
  const [isMuted, setIsMuted] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [showHowItWorks, setShowHowItWorks] = useState(false);

  // Create room modal state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [selectedGame, setSelectedGame] = useState<GameId>("ronda3d");
  const [hostNickname, setHostNickname] = useState("");
  const [interactionMode, setInteractionMode] = useState<InteractionMode>("MULTI_PHONE");
  const [isCreating, setIsCreating] = useState(false);
  const [launchingSoloGame, setLaunchingSoloGame] = useState<GameId | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const toggleSound = () => {
    sound.isMuted = !isMuted;
    setIsMuted(!isMuted);
    if (isMuted) sound.playCardFlip();
  };

  const handleJoinDirect = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = joinCodeInput.trim().toUpperCase();
    if (!clean) return;
    sound.playCardFlip();
    router.push(`/join/${clean}`);
  };

  const openCreateForGame = (gameId: GameId) => {
    sound.playCardFlip();
    setSelectedGame(gameId);
    if (
      gameId === "carbon3d" ||
      gameId === "dib3d" ||
      gameId === "ghammada"
    ) {
      setInteractionMode("MULTI_PHONE");
    }
    setCreateModalOpen(true);
  };

  const handleInstantSoloLaunch = async (
    gameId:
      | "hez23d"
      | "qasr3d"
      | "ronda3d"
      | "qafila3d"
      | "simsar3d"
      | "carbon3d"
  ) => {
    if (launchingSoloGame) return;
    sound.playCardFlip();
    if (gameId === "carbon3d") {
      router.push("/paintball?play=solo");
      return;
    }
    setLaunchingSoloGame(gameId);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hostNickname:
            gameId === "ronda3d"
              ? "معلم الروندا 🃏"
              : gameId === "hez23d"
              ? "سلطان هز 2 🔥"
              : gameId === "qasr3d"
              ? "أمير القصر 🏰"
              : gameId === "qafila3d"
              ? "سلطان القافلة 🐪"
              : gameId === "simsar3d"
              ? "الحاج السمسار 👑"
              : "STRIKER-1",
          gameId,
          mode: "MULTI_PHONE",
          locale: "darija",
          avatarSeed: "avatar_1",
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.roomCode) {
        await fetch(`/api/rooms/${data.roomCode}/start`, { method: "POST" });
        router.push(`/room/${data.roomCode}`);
        return;
      }
    } catch {}
    setLaunchingSoloGame(null);
  };

  const handleCreateRoom = async () => {
    if (!hostNickname.trim()) {
      setErrorMsg("عفاك دخل سميتك باش يعرفوك صحابك");
      return;
    }

    setIsCreating(true);
    setErrorMsg("");
    sound.playCardFlip();

    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hostNickname: hostNickname.trim(),
          gameId: selectedGame,
          mode: interactionMode,
          locale: "darija",
          avatarSeed: "avatar_" + Math.floor(Math.random() * 8 + 1),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || "تعذر إنشاء الغرفة. عاود حاول.");
        setIsCreating(false);
        return;
      }

      router.push(`/room/${data.roomCode}`);
    } catch {
      setErrorMsg("حدث خطأ فالشبكة. عاود حاول عفاك.");
      setIsCreating(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen">
      {/* Top Navigation */}
      <header className="w-full border-b border-jma3a-border/40 bg-jma3a-dark/80 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-jma3a-terracotta to-jma3a-gold p-0.5 shadow-lg shadow-jma3a-terracotta/20">
              <div className="w-full h-full bg-jma3a-dark rounded-[14px] flex items-center justify-center font-black text-jma3a-gold text-lg tracking-wider">
                JM
              </div>
            </div>
            <div>
              <span className="text-xl font-black tracking-wider text-jma3a-sand block">JMA3A</span>
              <span className="text-[10px] font-bold text-jma3a-gold tracking-widest uppercase block -mt-1">
                جماعة
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowHowItWorks(true)}
              className="p-2 rounded-xl text-jma3a-muted hover:text-jma3a-sand hover:bg-jma3a-surface transition-all flex items-center gap-1.5 text-xs font-semibold"
            >
              <HelpCircle className="w-4 h-4 text-jma3a-gold" />
              <span className="hidden sm:inline">كيفاش كنلعبو؟</span>
            </button>

            <button
              onClick={toggleSound}
              className="p-2 rounded-xl text-jma3a-muted hover:text-jma3a-sand hover:bg-jma3a-surface transition-all"
              title={isMuted ? "شغل الصوت" : "كتم الصوت"}
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-jma3a-gold" />}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative px-4 pt-10 pb-8 text-center max-w-3xl mx-auto">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-jma3a-surface border border-jma3a-gold/30 text-jma3a-gold text-xs font-bold mb-4 shadow-sm">
          <Sparkles className="w-3.5 h-3.5" />
          <span>ألعاب مغربية للأصدقاء والعائلة</span>
        </div>

        <h1 className="text-4xl sm:text-5xl md:text-6xl font-black text-jma3a-sand tracking-tight leading-tight mb-4">
          جمع الجماعة. اختار اللعبة. <br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-jma3a-gold via-amber-400 to-jma3a-terracotta">
            وبداو فالحين!
          </span>
        </h1>

        <p className="text-sm sm:text-base text-jma3a-muted max-w-xl mx-auto mb-8 leading-relaxed">
          ألعاب سهرات وتجمعات بدون تطبيق للتحميل وبدون تسجيل. الكل كيدخل فثواني بالكود أو QR سواء عندكم تليفوناتكم أو
          بتليفون واحد كيدوز بيناتكم!
        </p>

        {/* Quick Join Code Form */}
        <form
          onSubmit={handleJoinDirect}
          className="flex items-center max-w-md mx-auto p-1.5 rounded-2xl bg-jma3a-card border border-jma3a-border focus-within:border-jma3a-gold shadow-2xl mb-4 transition-all"
        >
          <input
            type="text"
            value={joinCodeInput}
            onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
            placeholder="عندك كود؟ كتبو هنا (مثال: JM-8821)"
            className="flex-1 px-4 py-3 bg-transparent text-jma3a-sand text-sm font-semibold placeholder:text-jma3a-muted/60 focus:outline-none tracking-wider text-right"
            maxLength={10}
          />
          <button
            type="submit"
            className="px-6 py-3 rounded-xl bg-jma3a-surface hover:bg-jma3a-border text-jma3a-sand font-bold text-sm border border-jma3a-border transition-all active:scale-95"
          >
            دخول
          </button>
        </form>
      </section>

      <a
        href="/dar-night"
        className="group relative mx-auto mb-4 flex min-h-[218px] w-[calc(100%-2rem)] max-w-4xl items-center overflow-hidden rounded-3xl border border-teal-200/50 bg-[#060e1c] shadow-2xl transition hover:border-teal-100 focus-visible:outline-2 focus-visible:outline-amber-200 sm:min-h-[244px]"
      >
        <span aria-hidden className="absolute inset-y-0 left-0 w-[66%] bg-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none sm:w-[65%]" style={{ backgroundImage: "url(/dar-night/wedding/cover.webp)", backgroundPosition: "33% 35%" }} />
        <span aria-hidden className="absolute inset-0 bg-[linear-gradient(90deg,transparent_29%,#060e1c24_38%,#060e1ceb_52%,#060e1c_65%)]" />
        <span className="relative flex w-[57%] flex-col items-start gap-1.5 px-4 py-5 sm:w-[50%] sm:px-8">
          <span className="text-xs font-black text-teal-200">جديد • بوحدك ولا بجوج</span>
          <strong className="flex items-center gap-2 text-[clamp(1.3rem,6.5vw,2.5rem)] font-black leading-tight text-amber-100">
            دار الغولة <span dir="ltr" className="rounded-md border border-amber-200/60 bg-amber-200/10 px-1.5 py-0.5 text-sm text-amber-200 sm:text-lg">3D</span>
          </strong>
          <span className="text-xs font-semibold leading-relaxed text-slate-100 sm:text-sm">عرس الجنون • عزم صاحبك، جمعو السّحر ديالكم وواجهو العروسة.</span>
          <span className="mt-2 inline-flex items-center gap-2 rounded-xl bg-teal-200 px-5 py-2.5 text-sm font-black text-slate-950 group-hover:brightness-110"><Play size={15} fill="currentColor" />بدا الليلة</span>
        </span>
      </a>

      <a
        href="/dar-lghoula"
        className="group relative mx-auto mb-4 flex min-h-[198px] w-[calc(100%-2rem)] max-w-4xl items-center overflow-hidden rounded-3xl border border-amber-300/50 bg-[#080e12] shadow-2xl transition hover:border-amber-200"
      >
        <span aria-hidden className="absolute inset-0 bg-cover bg-center opacity-80" style={{ backgroundImage: "url(/dar-lghoula/court.webp)" }} />
        <span aria-hidden className="absolute left-0 top-1/2 aspect-square w-[52%] max-w-[285px] -translate-y-1/2 transition-transform duration-500 group-hover:scale-105" style={{ background: "url(/dar-lghoula/cast.webp) center bottom / 300% 200% no-repeat" }} />
        <span aria-hidden className="absolute inset-0 bg-[linear-gradient(90deg,transparent_27%,#080e12d9_52%,#080e12_88%)]" />
        <span className="relative flex w-[61%] flex-col items-start gap-1 px-4 py-4 sm:px-8">
          <span className="text-xs font-black text-amber-300">مغامرة تعاونية • جوج لاعبين</span>
          <strong className="text-3xl font-black leading-tight text-amber-100 sm:text-4xl">دار الغولة</strong>
          <span className="text-xs font-semibold leading-relaxed text-slate-100 sm:text-sm">دوز من ظلّ صاحبك وفجّر السحر! واجهو الغولة بجوج ولا لعب مع مرافق.</span>
          <span className="mt-2 inline-flex items-center gap-2 rounded-xl bg-[#ffdc92] px-5 py-2.5 text-sm font-black text-stone-950 group-hover:brightness-110"><Play size={15} fill="currentColor"/>دخل للدار</span>
        </span>
      </a>

      <a
        href="/midnight"
        className="group relative mx-auto mb-4 flex min-h-[190px] w-[calc(100%-2rem)] max-w-4xl items-center overflow-hidden rounded-3xl border border-cyan-300/60 bg-[#121032] shadow-2xl transition hover:border-cyan-200"
      >
        <span aria-hidden className="absolute inset-y-0 left-0 w-[54%] bg-cover bg-center transition-transform duration-500 group-hover:scale-105" style={{ backgroundImage: "url(/midnight/rooftop.webp)" }} />
        <span aria-hidden className="absolute inset-0 bg-[linear-gradient(90deg,transparent_30%,#12103222_37%,#121032_54%)]" />
        <span className="relative flex w-[56%] flex-col items-start gap-1 px-4 py-4 sm:px-8">
          <span className="text-xs font-black text-cyan-300">جديد • صباغة السطح</span>
          <strong dir="ltr" className="whitespace-nowrap text-[clamp(1.03rem,4.75vw,2.5rem)] font-black italic leading-tight tracking-tighter text-white">SPLAT <span className="text-[#ffdf4c]">MIDNIGHT</span></strong>
          <span className="text-xs font-semibold leading-relaxed text-slate-100 sm:text-sm">نتا وواحد البوت ضد جوج بوتات. شكون غادي يصبغ السطح كتر فدقيقة؟</span>
          <span className="mt-2 inline-flex items-center gap-2 rounded-xl bg-cyan-300 px-5 py-2.5 text-sm font-black text-slate-950 shadow-[0_3px_0_#0686af] group-hover:brightness-110"><Play size={15} fill="currentColor"/>يلا نلعبو</span>
        </span>
      </a>

      <a
        href="/derb-kick"
        className="group relative mx-auto mb-4 flex min-h-[186px] w-[calc(100%-2rem)] max-w-4xl items-center overflow-hidden rounded-3xl border border-amber-300/60 bg-[#071d31] shadow-2xl transition hover:border-amber-300"
      >
        <span aria-hidden className="absolute inset-y-0 left-0 w-[64%] bg-cover bg-[center_40%] transition-transform duration-500 group-hover:scale-105" style={{ backgroundImage: "url(/derb-kick/volley.webp)" }} />
        <span aria-hidden className="absolute inset-0 bg-[linear-gradient(90deg,transparent_16%,#071d3122_32%,#071d31_63%)]" />
        <span className="relative flex w-[59%] flex-col items-start gap-1 px-4 py-4 sm:px-8">
          <span className="text-xs font-black text-amber-300">جديد • كورة الدرب</span>
          <strong dir="ltr" className="whitespace-nowrap text-[clamp(1.5rem,7.2vw,2.8rem)] font-black italic leading-tight tracking-tighter text-white">DERB <span className="text-[#ffdc43]">KICK</span></strong>
          <span className="text-xs font-semibold leading-relaxed text-slate-100 sm:text-sm">جرّ، صوّب وشوط! بوحدك ولا مع صاحبك، واللي سبق لـ 3 يربح.</span>
          <span className="mt-2 inline-flex items-center gap-2 rounded-xl bg-[#ffdc43] px-5 py-2.5 text-sm font-black text-slate-950 shadow-[0_3px_0_#d98213] group-hover:brightness-110"><Play size={15} fill="currentColor"/>العب دابا</span>
        </span>
      </a>

      <a
        href="/paintball"
        className="group relative mx-auto mb-2 flex w-[calc(100%-2rem)] max-w-4xl items-center justify-between gap-4 overflow-hidden rounded-3xl border border-cyan-400/55 bg-gradient-to-l from-[#141033] via-[#1c1338] to-[#261229] px-5 py-5 shadow-2xl transition-all hover:border-amber-300/80 hover:shadow-cyan-500/20 sm:px-7"
      >
        <span aria-hidden="true" className="pointer-events-none absolute -right-9 -top-20 h-64 w-64 rounded-full bg-cyan-400/20 blur-3xl" />
        <span aria-hidden="true" className="pointer-events-none absolute -left-9 -bottom-20 h-56 w-56 rounded-full bg-rose-500/20 blur-3xl" />
        <span className="relative grid gap-1 text-right">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-amber-300">
            <Sparkles className="w-3.5 h-3.5" />
            <span>جديد وحصري • Splat 3D: Medina Paintball</span>
          </span>
          <strong className="text-xl sm:text-2xl font-black tracking-tight text-white">
            سبلات 3D: صباغة المدينة 🎨🔥
          </strong>
          <span className="text-xs sm:text-sm text-slate-200">
            منظور الكتف 3P والأول 1P • بوتات ذكية 3v3 فالحين أو غرف جماعية بالويفي (1–8 لاعبين)
          </span>
        </span>
        <span className="relative inline-flex shrink-0 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-cyan-300 to-amber-300 px-4 py-3 text-sm font-black text-slate-950 shadow-lg group-hover:brightness-110 transition-all sm:px-5">
          <Play size={16} className="fill-slate-950" />
          <span>العب دابا</span>
        </span>
      </a>

      {/* Game Catalog Section */}
      <section className="px-4 py-8 max-w-5xl mx-auto w-full flex-1">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-2xl font-black text-jma3a-sand">شنو غادي نلعبو اليوم؟</h2>
            <p className="text-xs text-jma3a-muted">ألعاب جماعية ذكية بالتليفونات للأصدقاء والسهرات</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
          {GAMES.map((game) => (
            <div
              key={game.id}
              className="group relative rounded-3xl bg-jma3a-card/90 border border-jma3a-border/80 hover:border-jma3a-gold/60 p-6 flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl hover:shadow-jma3a-gold/10 overflow-hidden"
            >
              <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-white/5 to-transparent rounded-full blur-2xl pointer-events-none group-hover:scale-150 transition-transform" />

              <div>
                <div className="flex items-start justify-between mb-4">
                  <div className="p-2 rounded-2xl bg-jma3a-surface border border-jma3a-border group-hover:border-jma3a-gold/40 transition-colors">
                    {game.icon}
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border bg-gradient-to-r ${game.badgeColor}`}>
                    {game.tagline}
                  </span>
                </div>

                <h3 className="text-xl font-black text-jma3a-sand mb-2 group-hover:text-jma3a-gold transition-colors">
                  {game.title}
                </h3>

                <p className="text-xs text-jma3a-muted/90 leading-relaxed mb-5">
                  {game.description}
                </p>
              </div>

              <div>
                {/* Meta details */}
                <div className="flex items-center gap-4 py-3 border-t border-b border-jma3a-border/40 text-[11px] text-jma3a-muted mb-4">
                  <span className="flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-jma3a-gold" />
                    <span>{game.players}</span>
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-jma3a-gold" />
                    <span>{game.duration}</span>
                  </span>
                </div>

                {/* Play CTA Button */}
                {game.id === "ronda3d" ||
                game.id === "hez23d" ||
                game.id === "qasr3d" ||
                game.id === "qafila3d" ||
                game.id === "simsar3d" ||
                game.id === "carbon3d" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      onClick={() => openCreateForGame(game.id)}
                      className="py-3.5 px-3 rounded-2xl bg-gradient-to-r from-jma3a-terracotta to-jma3a-accent text-white font-bold text-xs sm:text-sm shadow-lg shadow-jma3a-terracotta/20 hover:brightness-110 active:scale-95 transition-all flex items-center justify-center gap-1.5"
                    >
                      <Play className="w-4 h-4 fill-white shrink-0" />
                      <span>
                        {game.id === "ronda3d" ||
                        game.id === "hez23d" ||
                        game.id === "qasr3d" ||
                        game.id === "qafila3d"
                          ? "غرفة مع الصحاب (1-4)"
                          : game.id === "simsar3d"
                          ? "غرفة مع الصحاب (1-6)"
                          : "غرفة بالويفي (1-8)"}
                      </span>
                    </button>
                    <button
                      onClick={() =>
                        handleInstantSoloLaunch(
                          game.id as
                            | "hez23d"
                            | "qasr3d"
                            | "ronda3d"
                            | "qafila3d"
                            | "simsar3d"
                            | "carbon3d"
                        )
                      }
                      disabled={Boolean(launchingSoloGame)}
                      className={`py-3.5 px-3 rounded-2xl border text-white font-bold text-xs sm:text-sm shadow-lg hover:brightness-110 active:scale-95 transition-all flex items-center justify-center gap-1.5 disabled:opacity-60 ${
                        game.id === "ronda3d"
                          ? "bg-gradient-to-r from-emerald-600 via-teal-600 to-amber-600 border-amber-300/85 shadow-emerald-500/30"
                          : game.id === "hez23d"
                          ? "bg-gradient-to-r from-amber-600 via-orange-600 to-emerald-600 border-amber-300/85 shadow-amber-500/30"
                          : game.id === "qasr3d"
                          ? "bg-gradient-to-r from-indigo-600 via-violet-600 to-amber-600 border-amber-300/85 shadow-indigo-500/30"
                          : game.id === "qafila3d"
                          ? "bg-gradient-to-r from-amber-500 via-orange-600 to-cyan-700 border-amber-300/80 shadow-amber-500/30"
                          : game.id === "simsar3d"
                          ? "bg-gradient-to-r from-emerald-500 to-amber-600 border-amber-300/70 shadow-emerald-500/25"
                          : "bg-gradient-to-r from-cyan-600 to-blue-700 border-cyan-400/50 shadow-cyan-500/20"
                      }`}
                    >
                      <Sparkles className="w-4 h-4 text-yellow-100 shrink-0" />
                      <span>
                        {launchingSoloGame === game.id ? "جاري الدخول..." : "لعب بوحدك Solo ⚡"}
                      </span>
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => openCreateForGame(game.id)}
                    className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-jma3a-terracotta to-jma3a-accent text-white font-bold text-sm shadow-lg shadow-jma3a-terracotta/20 hover:shadow-jma3a-terracotta/40 hover:brightness-110 active:scale-95 transition-all flex items-center justify-center gap-2"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    <span>بدا هاد اللعبة</span>
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="w-full border-t border-jma3a-border/40 py-6 px-4 text-center text-xs text-jma3a-muted space-y-2.5">
        <p>JMA3A (جماعة) — منصة ألعاب اجتماعية مغربية للأوقات الواقعية الحية ❤️</p>
        <p className="text-[11px] text-jma3a-muted/60">بنيت للمة، للضحك، وللأصحاب بلا شاشات معقدة</p>
        <div
          dir="ltr"
          className="pt-1 flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold text-jma3a-sand/90"
        >
          <span className="text-jma3a-muted">Created by:</span>
          <a
            href="https://github.com/sampiw"
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1 rounded-full bg-jma3a-surface/90 border border-slate-500/40 text-slate-200 hover:border-white/60 hover:text-white transition-all"
          >
            💻 GitHub @sampiw
          </a>
        </div>
      </footer>

      {/* Create Room Modal */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="relative w-full max-w-md rounded-3xl border border-jma3a-border bg-jma3a-card p-6 shadow-2xl text-right">
            <button
              onClick={() => setCreateModalOpen(false)}
              className="absolute top-4 left-4 p-2 rounded-full text-jma3a-muted hover:text-white bg-jma3a-surface"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-xl font-black text-jma3a-sand mb-1">إنشاء غرفة لعبة جديدة</h3>
            <p className="text-xs text-jma3a-muted mb-5">
              اللعبة المختارة: <strong className="text-jma3a-gold">{GAMES.find((g) => g.id === selectedGame)?.title}</strong>
            </p>

            {/* Host Nickname Input */}
            <div className="mb-4">
              <label className="text-xs text-jma3a-sand font-bold block mb-1.5">السمية ديالك (المولف / Host):</label>
              <input
                type="text"
                value={hostNickname}
                onChange={(e) => setHostNickname(e.target.value)}
                placeholder="مثال: يوسف، فاطمة، كبور..."
                className="w-full px-4 py-3 rounded-xl bg-jma3a-surface border border-jma3a-border text-jma3a-sand text-sm font-semibold focus:outline-none focus:border-jma3a-gold"
                maxLength={20}
              />
            </div>

            {/* Interaction Mode Selection */}
            <div className="mb-6">
              <label className="text-xs text-jma3a-sand font-bold block mb-1.5">طريقة اللعب فهاد الجلسة:</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setInteractionMode("MULTI_PHONE")}
                  className={`p-3 rounded-xl border text-right transition-all ${
                    interactionMode === "MULTI_PHONE"
                      ? "bg-jma3a-surface border-jma3a-gold text-jma3a-gold font-bold"
                      : "bg-jma3a-dark border-jma3a-border text-jma3a-muted hover:border-white/20"
                  }`}
                >
                  <Smartphone className="w-5 h-5 mb-1 text-jma3a-gold" />
                  <span className="text-xs font-bold block text-jma3a-sand">كل واحد بتليفونو</span>
                  <span className="text-[10px] text-jma3a-muted block">كيسكانيو QR ويلعبو</span>
                </button>

                <button
                  type="button"
                  onClick={() => setInteractionMode("ONE_PHONE")}
                  className={`p-3 rounded-xl border text-right transition-all ${
                    interactionMode === "ONE_PHONE"
                      ? "bg-jma3a-surface border-jma3a-gold text-jma3a-gold font-bold"
                      : "bg-jma3a-dark border-jma3a-border text-jma3a-muted hover:border-white/20"
                  }`}
                >
                  <Users className="w-5 h-5 mb-1 text-jma3a-terracotta" />
                  <span className="text-xs font-bold block text-jma3a-sand">تليفون واحد كيدور</span>
                  <span className="text-[10px] text-jma3a-muted block">بالحاجز السري التام</span>
                </button>
              </div>
            </div>

            {errorMsg && <p className="text-xs text-rose-400 mb-4">{errorMsg}</p>}

            <button
              onClick={handleCreateRoom}
              disabled={isCreating}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-jma3a-terracotta to-jma3a-accent text-white font-bold text-base shadow-xl shadow-jma3a-terracotta/30 hover:brightness-110 active:scale-95 transition-all flex items-center justify-center gap-2"
            >
              {isCreating ? <span>كنوجدو الغرفة...</span> : <span>إنشاء الغرفة وعرض الكود 🚀</span>}
            </button>
          </div>
        </div>
      )}

      {/* How it Works Modal */}
      {showHowItWorks && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="relative w-full max-w-md rounded-3xl border border-jma3a-border bg-jma3a-card p-6 shadow-2xl text-right">
            <button
              onClick={() => setShowHowItWorks(false)}
              className="absolute top-4 left-4 p-2 rounded-full text-jma3a-muted hover:text-white bg-jma3a-surface"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-xl font-black text-jma3a-sand mb-4 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-jma3a-gold" />
              <span>كيفاش كنلعبو فـ JMA3A؟</span>
            </h3>

            <div className="space-y-4 text-xs text-jma3a-sand/90 leading-relaxed">
              <div className="p-3.5 rounded-2xl bg-jma3a-surface/80 border border-jma3a-border">
                <strong className="text-jma3a-gold block mb-1 text-sm">1. واحد كيصاوب الغرفة</strong>
                <p>كيختار اللعبة (الذيب، الدخيل، مثلها...) وكيعلق كود الغرفة أو QR code قدام الجالسين.</p>
              </div>

              <div className="p-3.5 rounded-2xl bg-jma3a-surface/80 border border-jma3a-border">
                <strong className="text-jma3a-gold block mb-1 text-sm">2. الباقي كيدخلو فـ 5 ثواني</strong>
                <p>كيسكانيو بالكاميرا، كيدخلو سميتهم، وها هما واجدين بلا تسجيل وبلا تحميل تطبيق!</p>
              </div>

              <div className="p-3.5 rounded-2xl bg-jma3a-surface/80 border border-jma3a-border">
                <strong className="text-jma3a-gold block mb-1 text-sm">3. اللعب فالحياة الواقعية</strong>
                <p>التطبيق كيدبر الأدوار السرية، التوقيت، والتصويت، والتفاعل والضحك والتحدي كيدوز بيناتكم فالقعدة!</p>
              </div>

              <div className="p-3.5 rounded-2xl bg-jma3a-surface/80 border border-jma3a-border">
                <strong className="text-jma3a-gold block mb-1 text-sm">4. بدلو اللعبة بلا ما تعاودو الغرفة</strong>
                <p>ملي تساليو أي لعبة، كتقدرو تكليكيو &quot;بدلو اللعبة&quot; والجميع كيبقى مجموع فنفس الغرفة!</p>
              </div>
            </div>

            <button
              onClick={() => setShowHowItWorks(false)}
              className="w-full mt-6 py-3.5 rounded-2xl bg-jma3a-surface hover:bg-jma3a-border text-jma3a-sand font-bold text-sm border border-jma3a-border"
            >
              فهمت، يلا نبداو!
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
