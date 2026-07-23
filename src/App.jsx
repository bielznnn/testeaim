import { useState, useMemo, useEffect, useRef, createContext, useContext } from "react";
import { Search, X, ChevronRight, Copy, Check, User, Lock, MessageCircle, ArrowRight, ZoomIn, KeyRound, Loader2, ShieldAlert } from "lucide-react";
import { supabase } from "./lib/supabaseClient";
import { getDeviceId } from "./lib/fingerprint";

const LOGO_URL = "https://i.pinimg.com/736x/0c/e2/fe/0ce2fe87d48974a5310c09bca66acadf.jpg";

const LightboxContext = createContext(() => {});

function ZoomableImage({ src, alt, className }) {
  const openLightbox = useContext(LightboxContext);
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => openLightbox(src, alt)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") openLightbox(src, alt);
      }}
      className="relative group cursor-zoom-in outline-none"
    >
      <img src={src} alt={alt} className={className} loading="lazy" />
      <div className="absolute inset-0 rounded-md bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
        <div className="opacity-0 group-hover:opacity-100 transition-opacity bg-black/70 border border-[#a855f7] rounded-full p-2">
          <ZoomIn size={18} className="text-[#f1ecff]" />
        </div>
      </div>
    </div>
  );
}

function Lightbox({ src, alt, onClose }) {
  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!src) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-sm flex items-center justify-center p-6 cursor-zoom-out"
    >
      <button
        onClick={onClose}
        aria-label="Fechar"
        className="absolute top-5 right-5 bg-[#0c0c0e] border border-[#201f24] text-[#f1ecff] rounded-full p-2 hover:bg-[#201f24] transition-colors"
      >
        <X size={18} />
      </button>
      <img
        src={src}
        alt={alt}
        onClick={(e) => e.stopPropagation()}
        className="max-w-full max-h-full object-contain rounded-lg border border-[#201f24] cursor-default"
      />
    </div>
  );
}

function ParticleField() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const colors = ["rgba(168,85,247,", "rgba(124,58,237,", "rgba(192,132,252,"];
    let w, h, particles, raf;

    function resize() {
      w = canvas.width = canvas.offsetWidth;
      h = canvas.height = canvas.offsetHeight;
    }

    function makeParticles() {
      const count = Math.min(65, Math.floor((w * h) / 24000));
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random() * 4.5 + 2,
        vx: (Math.random() - 0.5) * 0.18,
        vy: -Math.random() * 0.25 - 0.05,
        alpha: Math.random() * 0.5 + 0.15,
        color: colors[Math.floor(Math.random() * colors.length)],
        pulse: Math.random() * Math.PI * 2,
      }));
    }

    function tick() {
      ctx.clearRect(0, 0, w, h);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.pulse += 0.02;
        if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
        if (p.x < -10) p.x = w + 10;
        if (p.x > w + 10) p.x = -10;
        const a = p.alpha * (0.7 + 0.3 * Math.sin(p.pulse));
        ctx.beginPath();
        ctx.fillStyle = p.color + a + ")";
        ctx.shadowBlur = 16;
        ctx.shadowColor = "rgba(168,85,247,0.8)";
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    }

    const onResize = () => { resize(); makeParticles(); };
    resize();
    makeParticles();
    tick();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(raf);
    };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />;
}

const CATEGORIES = [
  {
    "cat": "Tracking",
    "accent": "#a855f7",
    "desc": "Cenários de rastreio contínuo — seguir e ajustar a mira em alvos que se movem sem parar.",
    "rows": [
      {
        "name": "Tracking (Valorant)",
        "code": "KovaaKsEnragingPeriwinkleDrop",
        "desc": "Uma combinação de tracking reativo e preciso.",
        "reason": "Valorant é um jogo de reagir a alguém que dá peek, que está se movendo, ler esse movimento e ajustar a mira à cabeça. Tracking é reagir à mudança de direção do alvo, ler o movimento e ajustar a mira à cabeça. Parece bem parecido, e tracking parece ser a forma mais eficiente de treinar isso, por ser contínuo."
      },
      {
        "name": "Pure G Valorant Suppliment",
        "code": "KovaaKsTagging90Doublepump",
        "desc": "Basicamente o tracking reativo do 'Voltaics master fundamentals'.",
        "reason": "Feita para ser jogada em ordem aleatória, e só completada se você planeja fazer uma sessão longa da rotina PureG Valorant. Senão, jogue por uns dez ou quinze minutos."
      },
      {
        "name": "Tracking Perfection",
        "code": "KovaaKsBuffingPeachFlash",
        "desc": "Cenários de tracking de dificuldade média e fácil.",
        "reason": "Foco na técnica de tracking."
      },
      {
        "name": "Val Track West Proter Easy 2",
        "code": "KovaaKsChallengingTanSentinel",
        "desc": "Alguns cenários de tracking preciso.",
        "reason": "Treina a habilidade de fazer movimentos precisos com os dedos."
      },
      {
        "name": "Easy General Tracking West Proter",
        "code": "KovaaKsImpactingJebaitedBuy",
        "desc": "Cenários fáceis de tracking.",
        "reason": "Feita para ajudar iniciantes em aim training a aprender tracking."
      },
      {
        "name": "Psev Small Tracking",
        "code": "KovaaKsNerfingCapturedController",
        "desc": "Cenários pequenos de tracking.",
        "reason": "Ajuda a aprender a fazer tracking de alvos."
      },
      {
        "name": "Tracking Val",
        "code": "KovaaKsKillstreakingIndigoGod",
        "desc": "Cenários de tracking.",
        "reason": "Ajuda a reagir a alvos e a ter controle preciso."
      },
      {
        "name": "Smooth Tracking",
        "code": "KovaaKsCampingMiniAfk",
        "desc": "Cenários suaves de tracking.",
        "reason": "Aprenda o básico de tracking."
      },
      {
        "name": "Tracking Basic",
        "code": "KovaaKsChattingNastyNuns",
        "desc": "Cenários de tracking.",
        "reason": "Aprenda a fazer tracking."
      },
      {
        "name": "Tracking Val 25",
        "code": "KovaaKsAdventuringWetFlashbang",
        "desc": "Uma rotina pesada de tracking preciso.",
        "reason": "Melhora o controle preciso."
      },
      {
        "name": "2 Hours Slight Edit",
        "code": "KovaaKsAscendingViscousNano",
        "desc": "Um pouco mais focada em tracking.",
        "reason": ""
      },
      {
        "name": "VPD",
        "code": "KovaaKsFlankingDandelionMain",
        "desc": "Aprenda a mirar em jogos mais voltados a tracking.",
        "reason": ""
      },
      {
        "name": "Relaxed Tracking",
        "code": "KovaaKsNamedroppingDesertsandNuns",
        "desc": "Cenários de tracking.",
        "reason": ""
      },
      {
        "name": "25 Min Val Tracking Hard",
        "code": "KovaaKsScreamingClearedCashdrop",
        "desc": "Tracking preciso para beneficiar jogadores de Valorant.",
        "reason": ""
      }
    ]
  },
  {
    "cat": "Dynamic",
    "accent": "#ffb454",
    "desc": "Clicking dinâmico — alvos que fazem strafe, quicam ou se comportam de forma imprevisível.",
    "rows": [
      {
        "name": "Dynamic (Valorant)",
        "code": "KovaaKsExitfraggingPetulantSecret",
        "desc": "Vários cenários dinâmicos, com foco em leitura de alvo, strafe de inimigos e alvos que 'quicam' (parecido com Raze e Jett).",
        "reason": "Os bots de range não fazem strafe com frequência suficiente, então os cenários dinâmicos trazem mais desafio e mais strafe, embora o treino dentro do jogo continue importante."
      },
      {
        "name": "Dynamic 2",
        "code": "KovaaKsGearingAlmighty1x1",
        "desc": "Uma segunda versão, mais intensa, da rotina dinâmica original.",
        "reason": "Maior desafio para jogadores avançados."
      },
      {
        "name": "Dynamic Easy",
        "code": "KovaaKsMountingStaticDoublepump",
        "desc": "Uma variante mais fácil da playlist Dynamic original.",
        "reason": "Menos desafio para jogadores novos."
      },
      {
        "name": "Valorant and CS Dynamic",
        "code": "KovaaKsStrikingJitterySkybot",
        "desc": "Cenários dinâmicos feitos para imitar aspectos da mira de Valorant.",
        "reason": "O alvo vai e volta, clique nele como faria em Val. Foque em se ajustar aos alvos e acertá-los, sem 'potatoing'."
      },
      {
        "name": "Val Dynamic 25 min Easy",
        "code": "KovaaKsPoppingFlyGear",
        "desc": "Alguns cenários dinâmicos para treino de Valorant.",
        "reason": "Playlist fácil para preencher 25 minutos de dynamic de Val."
      },
      {
        "name": "West Proter Dynamic Predictable",
        "code": "KovaaKsStrafingSlipperyHipfire",
        "desc": "Playlist focada em cenários de clicking dinâmico previsível.",
        "reason": "Foco na habilidade de acertar alvos em movimento sem a distração da leitura aleatória de alvo, necessária na maioria das playlists."
      },
      {
        "name": "Short Dynamic West Proter",
        "code": "KovaaKsTeleportingSmoothGhostpeeker",
        "desc": "Playlist dinâmica rápida.",
        "reason": "Ajuda a praticar dynamic para Valorant e CS."
      },
      {
        "name": "n0tified Dynamic",
        "code": "KovaaKsStrikingFuchsiaDoublexp",
        "desc": "Rotina difícil de clicking dinâmico.",
        "reason": "Fazer as pessoas chorarem."
      },
      {
        "name": "WPV Dynamic Vert",
        "code": "KovaaKsCrossfiringPrismaticPharmercy",
        "desc": "Rotina de clicking dinâmico difícil e mais intensa verticalmente.",
        "reason": "Trabalha a habilidade de clicking dinâmico vertical."
      },
      {
        "name": "WP Dynamic Vert",
        "code": "KovaaKsCrossfiringPrismaticPharmercy",
        "desc": "Cenários dinâmicos com leve ênfase em verticalidade.",
        "reason": "Playlist dinâmica mais equilibrada que a maioria das que eu faço."
      },
      {
        "name": "Predictable Dynamic",
        "code": "KovaaKsZoningBurntsiennaModifier",
        "desc": "Cenários dinâmicos previsíveis.",
        "reason": "Enfatiza acertar um alvo em movimento, em vez de ler movimentos aleatórios."
      },
      {
        "name": "n0tified Dynamic Long",
        "code": "KovaaKsCapturingTaggedDub",
        "desc": "Cenários de clicking dinâmico randomizados.",
        "reason": "Treina a habilidade de acertar inimigos fazendo counter-strafe."
      },
      {
        "name": "Val Dynamic 15 min Easy",
        "code": "KovaaKsCrouchingViscousNightfall",
        "desc": "Alguns cenários de clicking dinâmico.",
        "reason": "Treina a habilidade de acertar inimigos dinâmicos."
      },
      {
        "name": "Easy General Dynamic West Proter",
        "code": "KovaaKsLosingJumpyBot",
        "desc": "Cenários fáceis de clicking dinâmico.",
        "reason": "Feita para ajudar iniciantes em aim training a aprender dynamic."
      },
      {
        "name": "Psev Small Dynamic",
        "code": "KovaaKsMountingCamouflagedReflex",
        "desc": "Cenários pequenos de clicking dinâmico.",
        "reason": "Foco em pequenos movimentos."
      },
      {
        "name": "Dynamic 30 Min",
        "code": "KovaaKsBuffingSepiaLoot",
        "desc": "Cenários dinâmicos.",
        "reason": "A playlist definitiva para enfrentar inimigos fazendo counter-strafe."
      },
      {
        "name": "WPV Horizontal Predictable Half",
        "code": "KovaaKsGearingGoodTacmap",
        "desc": "Clicking dinâmico previsível.",
        "reason": "Enfatiza acertar um alvo previsível."
      },
      {
        "name": "Shy Dynamic",
        "code": "KovaaKsAdsingWeeklyPick",
        "desc": "Bots dinâmicos estilo CS com ênfase em strafes curtos.",
        "reason": "Melhora a habilidade de flickar nos alvos."
      },
      {
        "name": "Random Dynamic Val",
        "code": "KovaaKsAdventuringGoatedCheater",
        "desc": "Cenários de clicking dinâmico randomizados.",
        "reason": "Melhora a habilidade de acertar inimigos fazendo counter-strafe."
      },
      {
        "name": "Random Dynamic 1 Hour",
        "code": "KovaaKsBunnyhoppingEasyCt",
        "desc": "Cenários dinâmicos.",
        "reason": "Melhora a habilidade de acertar inimigos fazendo counter-strafe."
      },
      {
        "name": "LGDynamic",
        "code": "KovaaKsChallengingRandomFinisher",
        "desc": "Clicking dinâmico.",
        "reason": "Para o LowGravity56 ficar menos ruim."
      }
    ]
  },
  {
    "cat": "Precisão",
    "accent": "#ff6b6b",
    "desc": "Cenários estáticos e pequenos ajustes finos, focados em controle e exatidão.",
    "rows": [
      {
        "name": "Aleksander Valorant",
        "code": "KovaaKsClearingJunglegreenChoke",
        "desc": "Supostamente uma cópia da rotina do pro de Valorant Aleksander. Precisão extrema em cenários bem pequenos.",
        "reason": "Boa para jogadores de nível intermediário-alto."
      },
      {
        "name": "Precision S Easy",
        "code": "KovaaKsGhostpeekingAlmightyPatrol",
        "desc": "Uma playlist de precisão fácil para jogadores menos habilidosos.",
        "reason": "Precisão bem leve. Útil para a maioria dos jogadores de Val, melhor para aimers de nível mais baixo."
      },
      {
        "name": "Precision Easy",
        "code": "KovaaKsPeakingTealArmor",
        "desc": "Versão completa da playlist anterior.",
        "reason": "Para desenvolver controle e ajustes precisos em aimers de nível mais baixo. Melhor para quem está trabalhando pequenos ajustes."
      },
      {
        "name": "Precision Easy Half",
        "code": "KovaaKsPerfectingThinGasmask",
        "desc": "Mais uma variante da Precision Easy original. É a mais curta.",
        "reason": "Mesma coisa que as outras duas."
      },
      {
        "name": "zFlazhy",
        "code": "KovaaKsPeakingAfkUlt",
        "desc": "Rotina geral de mira para Valorant.",
        "reason": "Feita como uma rotina de Valorant que dá para seguir em 20 minutos e ter tudo que se precisa do KovaaK's."
      },
      {
        "name": "Precision Aiming West Proter",
        "code": "KovaaKsSensingStaticBuystation",
        "desc": "Vários cenários estáticos.",
        "reason": "Feita como uma hnA3 mais longa e difícil."
      },
      {
        "name": "Precise Tracking West Proter",
        "code": "KovaaKsSneakingStaticTacmap",
        "desc": "Rotina genérica de smoothsphere e controlsphere.",
        "reason": "Feita para desafiar a precisão de jogadores próximos do nível prata do Voltaic."
      },
      {
        "name": "West Proter Precise Flicks",
        "code": "KovaaKsTaggingSmallQuest",
        "desc": "Alguns cenários estáticos e de suavidade.",
        "reason": "Ajuda a praticar linhas retas nos flicks. Mais curta que a hnA3."
      },
      {
        "name": "1HTMDPE",
        "code": "KovaaKsBouncingOrangePharmercy",
        "desc": "Cenários difíceis de tracking preciso.",
        "reason": "Melhora tiroteios de médio e longo alcance em Apex."
      },
      {
        "name": "Precise Extremism",
        "code": "KovaaKsPeekingInvincibleRifle",
        "desc": "Playlist focada em cenários estáticos bem pequenos.",
        "reason": "Níveis extremos de precisão nos movimentos dos dedos."
      },
      {
        "name": "WP 10 Min Precise Tracking",
        "code": "KovaaKsAcingButteryEnrage",
        "desc": "Playlist de 10 minutos focada em tracking preciso.",
        "reason": "Trabalha pequenos movimentos e habilidades de tracking."
      },
      {
        "name": "50 Minutes Of Precise Flicking West Proter",
        "code": "KovaaKsClearingCanaryPrecision",
        "desc": "Cenários pequenos de clicking e ts.",
        "reason": "Treina flicks precisos."
      },
      {
        "name": "Semi-Precise Tracking West Proter",
        "code": "KovaaKsCrankingChatfraggedFieldupgrade",
        "desc": "Cenários de tracking preciso um pouco maiores.",
        "reason": "Uma playlist de tracking preciso fácil."
      },
      {
        "name": "Precise 15",
        "code": "KovaaKsSneakingSilverRando",
        "desc": "15 minutos de cenários pequenos.",
        "reason": "Foco em clicking preciso."
      },
      {
        "name": "10 Min Precise Tracking",
        "code": "KovaaKsZoningGearedAntidive",
        "desc": "Cenários de tracking preciso.",
        "reason": "Melhora o controle preciso."
      },
      {
        "name": "Precise 10",
        "code": "KovaaKsWipingFuchsiaController",
        "desc": "Cenários de flicking preciso.",
        "reason": "Melhora o controle preciso ao flickar."
      },
      {
        "name": "2 Hours Of NKLS Hell",
        "code": "KovaaKsUltingTurquoiseAttachment",
        "desc": "Rotina de Val com foco em precisão e alta diversidade de cenários.",
        "reason": ""
      },
      {
        "name": "75 Minutes Val Precision",
        "code": "KovaaKsRocketingCapturedYellowbar",
        "desc": "Focada em aprender a ser preciso.",
        "reason": ""
      },
      {
        "name": "25 Min Precise Val",
        "code": "KovaaKsPeakingMaximumblueEntryfrag",
        "desc": "Trabalha a mira precisa.",
        "reason": ""
      },
      {
        "name": "Precise",
        "code": "KovaaKsAdventuringBrightChaingun",
        "desc": "Fazer movimentos pequenos e exatos.",
        "reason": ""
      },
      {
        "name": "Rome Precise",
        "code": "KovaaKsPerfectingFlankedStart",
        "desc": "Controle preciso para ajustes finos.",
        "reason": ""
      },
      {
        "name": "15 Min Precise Tracking",
        "code": "KovaaKsEntryfraggingCharcoalgrayVehicle",
        "desc": "Foco em fazer pequenos ajustes finos.",
        "reason": ""
      },
      {
        "name": "Precise Movements A",
        "code": "KovaaKsCamouflagingVioletEco",
        "desc": "",
        "reason": ""
      }
    ]
  },
  {
    "cat": "Velocidade",
    "accent": "#c084fc",
    "desc": "TAF, flicks e trocas de alvo — tudo voltado para ganhar rapidez na mira.",
    "rows": [
      {
        "name": "10 Minutes Of Speed",
        "code": "KovaaKsHeadshottingBlueFlank",
        "desc": "Cooler TAF e Close Fast Strafes fáceis, feito para ordem aleatória.",
        "reason": "Playlist curta feita para melhorar o tempo de reação e tiroteios de curto alcance. Jogar em ordem aleatória."
      },
      {
        "name": "zFlazhy Speed",
        "code": "KovaaKsRaidingAttachedDeathball",
        "desc": "Rotina geral de Val com foco em velocidade e algum foco em mira geral.",
        "reason": "Foco em velocidade, mirando rápido. Feita para ajudar a aumentar a velocidade de mira do zFlazhy."
      },
      {
        "name": "TAF Montage",
        "code": "KovaaKsResettingSmallFlash",
        "desc": "Rotina com várias variantes de TAF úteis para Valorant e outros tacFPS.",
        "reason": "Ajuda a trabalhar velocidade e a flickar rápido confiando na própria mira."
      },
      {
        "name": "Speed Flicks West Proter",
        "code": "KovaaKsRaidingFuchsiaFlash",
        "desc": "Lista de cenários de TAF e reflexo.",
        "reason": "Aumenta a velocidade dos flicks e ajuda a mirar mais rápido."
      },
      {
        "name": "West Proter Speed Flicks",
        "code": "KovaaKsSwitchingSmallAttrition",
        "desc": "Cenários de troca de alvo e reflexo.",
        "reason": "Feita para praticar flicks rápidos, mas é mais curta que a hnA1."
      },
      {
        "name": "Faster Tracking",
        "code": "KovaaKsCrouchingPulledFlash",
        "desc": "Alguns cenários reativos rápidos.",
        "reason": "Tiroteios de curto alcance em Apex."
      },
      {
        "name": "Speedy ZexRow",
        "code": "KovaaKsExitfraggingBrickredDrop",
        "desc": "Cenários de troca de alvo e reflexo.",
        "reason": "Feita para trabalhar a velocidade do ZexRow em Val."
      },
      {
        "name": "Val Peeks West Proter YT",
        "code": "KovaaKsCarryingTanBot",
        "desc": "Vários cenários que têm uma coisa em comum: velocidade.",
        "reason": "Treina a habilidade de acertar inimigos dando peek em Valorant."
      },
      {
        "name": "Easy General Flicking West Proter",
        "code": "KovaaKsJigglepeekingJebaitedSupport",
        "desc": "Cenários fáceis de flicking.",
        "reason": "Feita para ajudar iniciantes em aim training a aprender flicking."
      },
      {
        "name": "Psev Evasive",
        "code": "KovaaKsLosingCaffeinatedDiscord",
        "desc": "Cenários evasivos de ts.",
        "reason": "Foco em ajustar a velocidade entre dois alvos."
      },
      {
        "name": "Speed Flicks Easy",
        "code": "KovaaKsClippingGoldenochreVehicle",
        "desc": "Cenários de flicking baseados em velocidade.",
        "reason": "Aprenda a flickar mais rápido."
      },
      {
        "name": "Speedy Dynamic",
        "code": "KovaaKsCounterstrafingGoldenrodNano",
        "desc": "Cenários rápidos de clicking dinâmico.",
        "reason": "Aprenda a clicar em alvos que se movem rapidamente."
      },
      {
        "name": "30 Min Smooth Flick",
        "code": "KovaaKsPullingBurntsiennaBfg",
        "desc": "Focada em fazer linhas retas suaves.",
        "reason": ""
      },
      {
        "name": "15 Minutes Speed",
        "code": "KovaaKsScreamingCeruleanOperator",
        "desc": "Focada em aprender a flickar mais rápido.",
        "reason": ""
      },
      {
        "name": "Aim Faster",
        "code": "KovaaKsFlickingDenimBrush",
        "desc": "Mirar mais rápido e de forma mais reativa.",
        "reason": ""
      },
      {
        "name": "Rome Fast",
        "code": "KovaaKsPeekingFlankedBug",
        "desc": "Flicks reflexivos rápidos.",
        "reason": ""
      }
    ]
  },
  {
    "cat": "Reação",
    "accent": "#4ade80",
    "desc": "Cenários de reflexo — alvos que aparecem e somem, treinando tempo de reação.",
    "rows": [
      {
        "name": "Reaction",
        "code": "KovaaKsDodgingOrangeButton",
        "desc": "Alternância entre cenários de Cooler TAF e tracking reativo.",
        "reason": "Melhora o tempo de reação geral; o Cooler TAF treina a habilidade de flickar rapidamente sem ajustes, e o reativo treina pequenos ajustes contínuos para quando os flicks erram."
      },
      {
        "name": "Reactive Basic",
        "code": "KovaaKsBobbingPlumCheater",
        "desc": "Cenários baseados em reação, 5 minutos, um por um.",
        "reason": "Feita para aumentar o tempo de reação de jogadores novos, com quase nenhuma habilidade de tracking."
      },
      {
        "name": "Valorant Ultimate",
        "code": "KovaaKsChatfraggingAcedBlueberry",
        "desc": "Uma playlist bem reativa e baseada em microflicks.",
        "reason": "Treina reação e pequenos flicks, o tipo principal de mira em Valorant."
      },
      {
        "name": "15 Minute Reactivity",
        "code": "KovaaKsExitfraggingZonedDiscord",
        "desc": "Cenários baseados em reação.",
        "reason": "Treina reatividade."
      },
      {
        "name": "Easy General Reactions West Proter",
        "code": "KovaaKsNamedroppingKnockedDeserteagle",
        "desc": "Cenários fáceis baseados em reação.",
        "reason": "Feita para ajudar iniciantes em aim training a aprender a reagir."
      },
      {
        "name": "Accel Aim Bot",
        "code": "KovaaKsBloomingSaltyCatalyst",
        "desc": "Cenários de TS e reflexo.",
        "reason": "Aprenda a flickar mais rápido com aceleração (accel)."
      },
      {
        "name": "Reactions",
        "code": "KovaaKsPingingDiagonalTacmap",
        "desc": "Cenários de flicking baseados em reflexo.",
        "reason": "Uma playlist para aprender a flickar mais rápido."
      },
      {
        "name": "Reacting",
        "code": "KovaaKsTrollingBaitedBlueberry",
        "desc": "Cenários onde alvos aparecem e desaparecem.",
        "reason": "Aprenda a reagir quando você é peekado."
      },
      {
        "name": "Reacting and Speed",
        "code": "KovaaKsClickingOlivegreenMain",
        "desc": "Cenários de flicking baseados em reação.",
        "reason": "Melhora o tempo de reação ao flickar."
      },
      {
        "name": "Reactions 10 Min",
        "code": "KovaaKsAscendingGodlikeOfftank",
        "desc": "Cenários baseados em reação.",
        "reason": "Melhora a habilidade de reagir a alvos."
      },
      {
        "name": "LGReaction",
        "code": "KovaaKsPickingGrayLostsector",
        "desc": "Uma playlist de flicking baseada em velocidade.",
        "reason": "Para o LowGravity56 ficar menos ruim."
      },
      {
        "name": "Reactivity",
        "code": "KovaaKsBoomstickingEggplantSecret",
        "desc": "Tracking para voltar a mirar no alvo.",
        "reason": ""
      },
      {
        "name": "Randomized Dynamic + Reactions",
        "code": "KovaaKsZoningBraveAdd",
        "desc": "Reação e dynamic randomizado.",
        "reason": ""
      },
      {
        "name": "25 Minutes Reactions",
        "code": "KovaaKsRocketingChestnutFinisher",
        "desc": "Aprenda a reagir e depois flickar nos alvos.",
        "reason": ""
      },
      {
        "name": "25 Min Dynamic Val React Focus",
        "code": "KovaaKsSneakingClippyMonster",
        "desc": "Reagir a mudanças de direção aleatórias, como inimigos fazendo counter-strafe.",
        "reason": ""
      }
    ]
  },
  {
    "cat": "Microajustes",
    "accent": "#38bdf8",
    "desc": "Pequenos movimentos finos de mão/dedos, o refinamento final da mira.",
    "rows": [
      {
        "name": "Val Track West Proter Easy",
        "code": "KovaaKsRocketingGodlikeBuystation",
        "desc": "Alguns cenários de tracking preciso.",
        "reason": "Ajuda com microajustes em jogos tacFPS."
      },
      {
        "name": "Micro Adjustments West Proter Easy",
        "code": "KovaaKsSensingGoldenochreLowground",
        "desc": "Alguns cenários pequenos de flick angulado e controlsphere platinum.",
        "reason": "Ajuda com microajustes em jogos tacFPS."
      },
      {
        "name": "Micro Tracking West Proter",
        "code": "KovaaKsStrikingSlowDeathball",
        "desc": "Vertsphere e controlsphere.",
        "reason": "Foco no controle motor pequeno e preciso necessário nos microajustes."
      },
      {
        "name": "Micro Adjustments 30 West Proter",
        "code": "KovaaKsAfkingTurquoiseDunk",
        "desc": "Playlist rápida de microajustes.",
        "reason": "Treina velocidade e técnica em microajustes."
      },
      {
        "name": "Micro Adjustments Fast West Proter",
        "code": "KovaaKsBuyingWhiteOfficer",
        "desc": "Rotina simples de microajustes.",
        "reason": "Feita para ser jogada com foco em velocidade."
      },
      {
        "name": "15 Minute Micros West Proter",
        "code": "KovaaKsEnragingWideSkybot",
        "desc": "Troca de alvo e tracking para melhorar microajustes.",
        "reason": "Treina microajustes."
      },
      {
        "name": "Precise Extremism Psev Edition",
        "code": "KovaaKsParachutingCeruleanAntidive",
        "desc": "Cenários estáticos pequenos.",
        "reason": "Foco em clicking pequeno para microajustes."
      },
      {
        "name": "Bigman Cartoon's Speedy Micros",
        "code": "KovaaKsPullingJunglegreenFireteam",
        "desc": "Cenários de troca de alvo.",
        "reason": "Aprenda a microajustar rapidamente."
      },
      {
        "name": "Precise Movements",
        "code": "KovaaKsQuestingEasyImpact",
        "desc": "Cenários com alvos relativamente pequenos.",
        "reason": "Enfatiza micromovimentos precisos."
      }
    ]
  },
  {
    "cat": "Técnica e Empunhadura",
    "accent": "#f472b6",
    "desc": "Grip, anti-mirroring e postura — a base física por trás da mira.",
    "rows": [
      {
        "name": "Learn Fingertip",
        "code": "KovaaKsPatrollingBurntsiennaDeserteagle",
        "desc": "Cenários de clicking estáticos e dinâmicos relativamente pequenos.",
        "reason": "Feita para 5cm/360, para deixar o usuário mais confortável com o grip fingertip."
      },
      {
        "name": "Upper Arm Aim",
        "code": "KovaaKsResettingMountedFaction",
        "desc": "Grande quantidade de cenários com delta theta (ângulo) largo.",
        "reason": "Ajuda a mirar usando o braço, especialmente se você está mais confortável com movimento de pulso."
      },
      {
        "name": "Uncomfortable Positioning",
        "code": "link Aim Lab",
        "desc": "Uma playlist do Aim Lab com cenários majoritariamente estáticos e de ângulo largo.",
        "reason": "Feita para te forçar até a borda do mousepad, onde você fica desconfortável."
      },
      {
        "name": "Anti Mirror",
        "code": "KovaaKsCounterstrafingNarrowDodge",
        "desc": "Cenários de anti-espelhamento, tanto de tracking quanto de clicking.",
        "reason": "Feita para deixar as pessoas mais confortáveis com anti-mirroring, especialmente em jogos de TTK baixo onde espelhar pode decidir a partida, como em Val."
      },
      {
        "name": "Bullying Palm Grippers",
        "code": "KovaaKsSwitchingJumboInitiator",
        "desc": "Cenários precisos com bastante movimento vertical, de tracking e clicking estático.",
        "reason": "Feita para convencer usuários de grip 'palm' de que o grip deles não é eficaz."
      },
      {
        "name": "COD Easy",
        "code": "KovaaKsPeakingJunglegreenFalldamage",
        "desc": "Principalmente troca de alvo.",
        "reason": "Troque entre alvos rapidamente."
      },
      {
        "name": "Wide Flicks",
        "code": "KovaaKsPeekingKnockedCamp",
        "desc": "Cenários que enfatizam movimento e/ou flicks de ângulo largo.",
        "reason": "Aprenda a usar as bordas do seu mousepad."
      },
      {
        "name": "MEGA Grip Finding",
        "code": "KovaaKsCapturingMiniPlunder",
        "desc": "Cenários pequenos e ts.",
        "reason": "Encontre um grip (empunhadura)."
      },
      {
        "name": "Grip Finding",
        "code": "KovaaKsBouncingExtraDeathball",
        "desc": "Trabalha a busca por um grip (empunhadura).",
        "reason": ""
      },
      {
        "name": "Stop Shaking",
        "code": "KovaaKsBuyingVerticalTank",
        "desc": "",
        "reason": ""
      }
    ]
  },
  {
    "cat": "Aquecimento",
    "accent": "#fbbf24",
    "desc": "Rotinas curtas para aquecer antes de jogar Valorant.",
    "rows": [
      {
        "name": "Mega Warm Up",
        "code": "KovaaKsBloomingMagentaTacmap",
        "desc": "Cenários parecidos com Valorant.",
        "reason": "Aquecimento para Valorant."
      },
      {
        "name": "10 Min Val Gen Warm Up",
        "code": "KovaaKsNerfingFarCard",
        "desc": "Aquecimento fácil para Valorant.",
        "reason": ""
      }
    ]
  },
  {
    "cat": "Geral / Outros",
    "accent": "#9ca3af",
    "desc": "Rotinas completas que misturam vários tipos de cenário em uma só playlist.",
    "rows": [
      {
        "name": "kek3xhalf",
        "code": "KovaaKsNerfingBuggedSentinel",
        "desc": "Uma versão cortada pela metade da terceira rotina hnA.",
        "reason": "Para quem tem pouco tempo treinar mira gastando menos tempo com pathing eficiente."
      },
      {
        "name": "Regular Aim West Proter",
        "code": "KovaaKsStrikingTanShard",
        "desc": "Todo tipo de cenário necessário para treinar Valorant.",
        "reason": "Feita para praticar todos os diferentes tipos de mira em Valorant. Para jogadores que não são top tier nem perto disso."
      },
      {
        "name": "hnA1",
        "code": "KovaaKsNamedroppingPlumFov",
        "desc": "Literalmente a primeira rotina hnA do guia hnA, não é minha.",
        "reason": "Economiza tempo de quem iria consultar o guia e esta planilha. /speed"
      },
      {
        "name": "Normal Pacing",
        "code": "KovaaKsStrikingSlowPlunder",
        "desc": "Alguns cenários de flick.",
        "reason": "Pratique o ritmo da sua mira como você normalmente faria no jogo."
      },
      {
        "name": "Static Smooth",
        "code": "KovaaKsPlunderingDinkedLowground",
        "desc": "Cenários estáticos suaves.",
        "reason": "Uma playlist para aprender a flickar com suavidade."
      },
      {
        "name": "No COMs",
        "code": "KovaaKsUltingBaitedScoutrifle",
        "desc": "Cenários com multiplicador de headshot.",
        "reason": "Aprenda a mirar na cabeça."
      },
      {
        "name": "WPV Predictable (Hori) Med Shortened",
        "code": "KovaaKsVibratingBlackHighground",
        "desc": "Uma versão encurtada da WPV Predictable (Hori) Med.",
        "reason": "Aprenda a acertar alvos previsíveis em movimento."
      },
      {
        "name": "30 Min Easy Val",
        "code": "KovaaKsAfkingCornflowerOptic",
        "desc": "Cenários.",
        "reason": "Melhora em Valorant, para quem é novo no mnk."
      },
      {
        "name": "Moving Targets",
        "code": "KovaaKsMountingMagentaOptic",
        "desc": "Trabalha acertar inimigos em movimento.",
        "reason": ""
      },
      {
        "name": "Vertical Angles",
        "code": "KovaaKsWipingBoxedClear",
        "desc": "Trabalha acertar tiros verticais.",
        "reason": ""
      },
      {
        "name": "VGI",
        "code": "KovaaKsNamedroppingFantasticFeed",
        "desc": "Mecânicas gerais de Val, com ênfase em movimento.",
        "reason": ""
      },
      {
        "name": "30 Min RandLongStrafeHeavy",
        "code": "KovaaKsFlankingChestnutTacmap",
        "desc": "Dynamic randomizado de Val enfatizando strafes longos.",
        "reason": ""
      },
      {
        "name": "25 Min Gen Val",
        "code": "KovaaKsSwitchingCopperDps",
        "desc": "Uma rotina geral de Valorant.",
        "reason": ""
      },
      {
        "name": "Jord1",
        "code": "KovaaKsDodging90Teleport",
        "desc": "",
        "reason": ""
      }
    ]
  }
];

// ============================================================================
// Fluxo de autenticação com Supabase:
// - "login_account", "validate_key", "register_account", "check_hwid_registered"
//   são funções RPC no Postgres (veja supabase/schema.sql). A senha nunca é
//   comparada no front-end, e a tabela de contas/keys não é legível
//   diretamente pela anon key (RLS bloqueia tudo, só as funções acessam).
// ============================================================================

const AUTH_STEPS = {
  LOGIN: "login",
  KEY: "key",
  REGISTER: "register",
};

function LoginScreen({ onSuccess }) {
  const [step, setStep] = useState(AUTH_STEPS.LOGIN);
  const [deviceId, setDeviceId] = useState(null);
  const [hwidHasAccount, setHwidHasAccount] = useState(null); // null = carregando

  // usuário/senha (login)
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [error, setError] = useState("");
  const [shake, setShake] = useState(false);
  const [loading, setLoading] = useState(false);

  // registro de key
  const [keyInput, setKeyInput] = useState("");
  const [keyError, setKeyError] = useState("");
  const [keyLoading, setKeyLoading] = useState(false);
  const [validatedKey, setValidatedKey] = useState(null);

  // registro de usuário/senha (após key validada)
  const [newUser, setNewUser] = useState("");
  const [newPass, setNewPass] = useState("");
  const [newPass2, setNewPass2] = useState("");
  const [registerError, setRegisterError] = useState("");
  const [registerLoading, setRegisterLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const id = await getDeviceId();
      if (cancelled) return;
      setDeviceId(id);
      const { data, error } = await supabase.rpc("check_hwid_registered", { p_hwid: id });
      if (cancelled) return;
      if (error) {
        console.error("Falha ao verificar HWID:", error);
        setHwidHasAccount(false); // fail-safe: mostra o botão em caso de erro de conexão
      } else {
        setHwidHasAccount(Boolean(data));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function triggerShake() {
    setShake(true);
    setTimeout(() => setShake(false), 350);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!deviceId || loading) return;
    setLoading(true);
    setError("");

    const { data, error: rpcError } = await supabase.rpc("login_account", {
      p_username: user.trim(),
      p_password: pass,
      p_hwid: deviceId,
    });

    setLoading(false);

    const result = Array.isArray(data) ? data[0] : data;

    if (rpcError || !result?.success) {
      const reason = result?.reason;
      if (reason === "acesso_nao_autorizado") {
        setError("Acesso não autorizado: esta conta está vinculada a outro dispositivo.");
      } else {
        setError("Usuário ou senha incorretos.");
      }
      setPass("");
      triggerShake();
      return;
    }

    onSuccess();
  }

  async function handleValidateKey(e) {
    e.preventDefault();
    if (!deviceId || keyLoading) return;
    setKeyLoading(true);
    setKeyError("");

    const { data, error: rpcError } = await supabase.rpc("validate_key", {
      p_key: keyInput.trim(),
      p_hwid: deviceId,
    });

    setKeyLoading(false);
    const result = Array.isArray(data) ? data[0] : data;

    if (rpcError || !result?.valid) {
      const messages = {
        key_invalida: "Key inválida.",
        key_ja_utilizada: "Esta key já foi utilizada em outro dispositivo.",
        hwid_ja_possui_conta: "Este dispositivo já possui uma conta registrada.",
      };
      setKeyError(messages[result?.reason] || "Não foi possível validar a key. Tente novamente.");
      return;
    }

    setValidatedKey(keyInput.trim());
    setStep(AUTH_STEPS.REGISTER);
  }

  async function handleRegister(e) {
    e.preventDefault();
    if (!deviceId || registerLoading) return;
    setRegisterError("");

    if (newPass !== newPass2) {
      setRegisterError("As senhas não coincidem.");
      return;
    }
    if (newUser.trim().length < 3) {
      setRegisterError("Usuário deve ter ao menos 3 caracteres.");
      return;
    }
    if (newPass.length < 4) {
      setRegisterError("Senha deve ter ao menos 4 caracteres.");
      return;
    }

    setRegisterLoading(true);
    const { data, error: rpcError } = await supabase.rpc("register_account", {
      p_key: validatedKey,
      p_hwid: deviceId,
      p_username: newUser.trim(),
      p_password: newPass,
    });
    setRegisterLoading(false);

    const result = Array.isArray(data) ? data[0] : data;

    if (rpcError || !result?.success) {
      const messages = {
        key_invalida: "Key inválida.",
        key_ja_utilizada: "Esta key já foi utilizada em outro dispositivo.",
        hwid_ja_possui_conta: "Este dispositivo já possui uma conta registrada.",
        usuario_ja_existe: "Este nome de usuário já está em uso.",
        dados_invalidos: "Dados inválidos.",
      };
      setRegisterError(messages[result?.reason] || "Não foi possível concluir o registro.");
      return;
    }

    // Sucesso: volta para a tela inicial de login, já com HWID vinculado
    setHwidHasAccount(true);
    setStep(AUTH_STEPS.LOGIN);
    setUser(newUser.trim());
    setPass("");
    setKeyInput("");
    setValidatedKey(null);
    setNewUser("");
    setNewPass("");
    setNewPass2("");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#000000] overflow-hidden">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 800px 500px at 20% 20%, rgba(168,85,247,0.20), transparent 60%), radial-gradient(ellipse 700px 500px at 80% 80%, rgba(124,58,237,0.16), transparent 60%)",
        }}
      />
      <ParticleField />
      <div className="relative z-10 flex flex-col items-center text-center px-8 py-8 max-w-md w-full">
        <div
          className="w-20 h-20 rounded-[20px] overflow-hidden flex items-center justify-center font-extrabold text-2xl mb-5"
          style={{
            background: "linear-gradient(145deg, #7c3aed, #c084fc)",
            boxShadow: "0 12px 45px rgba(168,85,247,0.4)",
          }}
        >
          <img src={LOGO_URL} alt="aimtraining" className="w-full h-full object-cover" />
        </div>
        <h1
          className="text-4xl font-extrabold tracking-tight mb-2"
          style={{
            background: "linear-gradient(145deg, #ffffff, #9a95a8)",
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            color: "transparent",
          }}
        >
          aimtraining
        </h1>
        <p className="text-[#9a95a8] text-sm leading-relaxed mb-8">
          {step === AUTH_STEPS.LOGIN &&
            "Sua mira não vai melhorar sozinha. Acesse o arsenal de rotinas usado por quem já subiu de rank — e sinta a diferença já no primeiro treino."}
          {step === AUTH_STEPS.KEY && "Insira sua key de acesso para registrar este dispositivo."}
          {step === AUTH_STEPS.REGISTER && "Key validada! Agora escolha seu usuário e senha."}
        </p>

        {step === AUTH_STEPS.LOGIN && (
          <a
            href="https://discord.gg/aimtraining"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 w-full bg-[#0c0c0e] border border-[#201f24] rounded-xl px-4 py-3 mb-4 no-underline text-[#f1ecff] hover:border-[#5865f2] hover:bg-[#131315] transition-all"
          >
            <span className="w-10 h-10 rounded-[10px] flex items-center justify-center flex-shrink-0 bg-[#5865f2]/15 text-[#5865f2]">
              <MessageCircle size={22} />
            </span>
            <span className="flex flex-col items-start gap-0.5 flex-1">
              <strong className="text-sm font-bold">Entre no Discord</strong>
              <span className="text-xs text-[#5c5768]">discord.gg/aimtraining</span>
            </span>
            <ArrowRight size={16} className="text-[#5c5768] flex-shrink-0" />
          </a>
        )}

        {step === AUTH_STEPS.LOGIN && (
          <>
            <form
              onSubmit={handleSubmit}
              className={"flex flex-col gap-2.5 w-full mb-2.5" + (shake ? " animate-shake" : "")}
            >
              <div className="relative">
                <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5c5768] pointer-events-none" />
                <input
                  type="text"
                  value={user}
                  onChange={(e) => setUser(e.target.value)}
                  placeholder="Usuário"
                  autoComplete="username"
                  required
                  className="w-full bg-[#0c0c0e] border border-[#201f24] text-[#f1ecff] rounded-xl py-3 pl-10 pr-3.5 text-sm outline-none focus:border-[#a855f7] focus:bg-[#131315] transition-colors"
                />
              </div>
              <div className="relative">
                <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5c5768] pointer-events-none" />
                <input
                  type="password"
                  value={pass}
                  onChange={(e) => setPass(e.target.value)}
                  placeholder="Senha"
                  autoComplete="current-password"
                  required
                  className="w-full bg-[#0c0c0e] border border-[#201f24] text-[#f1ecff] rounded-xl py-3 pl-10 pr-3.5 text-sm outline-none focus:border-[#a855f7] focus:bg-[#131315] transition-colors"
                />
              </div>
              {error && (
                <p className="flex items-center gap-1.5 text-[#ff6b6b] text-xs text-left -mt-0.5 mb-0.5">
                  <ShieldAlert size={13} className="flex-shrink-0" />
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={loading || !deviceId}
                className="w-full flex items-center justify-center gap-2 text-white font-bold text-sm py-3.5 rounded-xl border-none cursor-pointer transition-transform hover:-translate-y-0.5 disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0"
                style={{
                  background: "linear-gradient(135deg, #7c3aed, #c084fc)",
                  boxShadow: "0 10px 30px rgba(168,85,247,0.3)",
                }}
              >
                {loading ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <>
                    Entrar
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>

            {hwidHasAccount === false && (
              <button
                type="button"
                onClick={() => {
                  setStep(AUTH_STEPS.KEY);
                  setKeyError("");
                }}
                className="w-full flex items-center justify-center gap-2 text-[#f1ecff] font-semibold text-sm py-3 rounded-xl cursor-pointer transition-colors bg-transparent border border-[#201f24] hover:border-[#a855f7] hover:bg-[#a855f7]/[0.08]"
              >
                <KeyRound size={15} />
                Registrar Key
              </button>
            )}
          </>
        )}

        {step === AUTH_STEPS.KEY && (
          <form onSubmit={handleValidateKey} className="flex flex-col gap-2.5 w-full mb-2.5">
            <div className="relative">
              <KeyRound size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5c5768] pointer-events-none" />
              <input
                type="text"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="Sua key de acesso"
                autoComplete="off"
                autoFocus
                required
                className="w-full bg-[#0c0c0e] border border-[#201f24] text-[#f1ecff] rounded-xl py-3 pl-10 pr-3.5 text-sm outline-none focus:border-[#a855f7] focus:bg-[#131315] transition-colors"
              />
            </div>
            {keyError && (
              <p className="flex items-center gap-1.5 text-[#ff6b6b] text-xs text-left -mt-0.5 mb-0.5">
                <ShieldAlert size={13} className="flex-shrink-0" />
                {keyError}
              </p>
            )}
            <button
              type="submit"
              disabled={keyLoading || !deviceId}
              className="w-full flex items-center justify-center gap-2 text-white font-bold text-sm py-3.5 rounded-xl border-none cursor-pointer transition-transform hover:-translate-y-0.5 disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0"
              style={{
                background: "linear-gradient(135deg, #7c3aed, #c084fc)",
                boxShadow: "0 10px 30px rgba(168,85,247,0.3)",
              }}
            >
              {keyLoading ? <Loader2 size={16} className="animate-spin" /> : <>Validar Key<ArrowRight size={16} /></>}
            </button>
            <button
              type="button"
              onClick={() => setStep(AUTH_STEPS.LOGIN)}
              className="w-full text-center text-xs text-[#5c5768] hover:text-[#f1ecff] bg-transparent border-none cursor-pointer py-1.5 transition-colors"
            >
              Voltar para o login
            </button>
          </form>
        )}

        {step === AUTH_STEPS.REGISTER && (
          <form onSubmit={handleRegister} className="flex flex-col gap-2.5 w-full mb-2.5">
            <div className="relative">
              <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5c5768] pointer-events-none" />
              <input
                type="text"
                value={newUser}
                onChange={(e) => setNewUser(e.target.value)}
                placeholder="Escolha um usuário"
                autoComplete="username"
                autoFocus
                required
                className="w-full bg-[#0c0c0e] border border-[#201f24] text-[#f1ecff] rounded-xl py-3 pl-10 pr-3.5 text-sm outline-none focus:border-[#a855f7] focus:bg-[#131315] transition-colors"
              />
            </div>
            <div className="relative">
              <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5c5768] pointer-events-none" />
              <input
                type="password"
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                placeholder="Escolha uma senha"
                autoComplete="new-password"
                required
                className="w-full bg-[#0c0c0e] border border-[#201f24] text-[#f1ecff] rounded-xl py-3 pl-10 pr-3.5 text-sm outline-none focus:border-[#a855f7] focus:bg-[#131315] transition-colors"
              />
            </div>
            <div className="relative">
              <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5c5768] pointer-events-none" />
              <input
                type="password"
                value={newPass2}
                onChange={(e) => setNewPass2(e.target.value)}
                placeholder="Confirme a senha"
                autoComplete="new-password"
                required
                className="w-full bg-[#0c0c0e] border border-[#201f24] text-[#f1ecff] rounded-xl py-3 pl-10 pr-3.5 text-sm outline-none focus:border-[#a855f7] focus:bg-[#131315] transition-colors"
              />
            </div>
            {registerError && (
              <p className="flex items-center gap-1.5 text-[#ff6b6b] text-xs text-left -mt-0.5 mb-0.5">
                <ShieldAlert size={13} className="flex-shrink-0" />
                {registerError}
              </p>
            )}
            <button
              type="submit"
              disabled={registerLoading || !deviceId}
              className="w-full flex items-center justify-center gap-2 text-white font-bold text-sm py-3.5 rounded-xl border-none cursor-pointer transition-transform hover:-translate-y-0.5 disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0"
              style={{
                background: "linear-gradient(135deg, #7c3aed, #c084fc)",
                boxShadow: "0 10px 30px rgba(168,85,247,0.3)",
              }}
            >
              {registerLoading ? <Loader2 size={16} className="animate-spin" /> : <>Concluir registro<ArrowRight size={16} /></>}
            </button>
          </form>
        )}
      </div>
      <style>{`
        @keyframes shakeKeys {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-6px); }
          40% { transform: translateX(5px); }
          60% { transform: translateX(-4px); }
          80% { transform: translateX(3px); }
        }
        .animate-shake { animation: shakeKeys .35s ease; }
      `}</style>
    </div>
  );
}

function CopyButton({ code }) {
  const [state, setState] = useState("idle"); // idle | copied | failed

  async function handleCopy() {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(code);
      } else {
        const ta = document.createElement("textarea");
        ta.value = code;
        ta.style.position = "fixed";
        ta.style.left = "-1000px";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 1200);
  }

  return (
    <button
      onClick={handleCopy}
      title="Copiar código"
      aria-label="Copiar código"
      className={
        "inline-flex items-center justify-center w-6 h-6 rounded-md border-none cursor-pointer flex-shrink-0 transition-colors " +
        (state === "copied"
          ? "text-[#4ade80] bg-[#4ade80]/10"
          : state === "failed"
          ? "text-[#ff6b6b] bg-[#ff6b6b]/10"
          : "text-[#5c5768] bg-transparent hover:text-[#f1ecff] hover:bg-white/[0.06]")
      }
    >
      {state === "copied" ? <Check size={13} /> : <Copy size={13} />}
    </button>
  );
}

function PlaylistRow({ row, expanded, onToggle }) {
  const hasDetails = Boolean(row.desc || row.reason);
  return (
    <tr className="border-t border-[#201f24]">
      <td className="py-3 px-3.5 align-top whitespace-nowrap">
        <button
          onClick={onToggle}
          className="flex items-center gap-1.5 bg-transparent border-none cursor-pointer text-[#f1ecff] text-[13.5px] font-semibold p-0"
        >
          <ChevronRight
            size={14}
            className="transition-transform flex-shrink-0"
            style={{ transform: expanded ? "rotate(90deg)" : "rotate(0deg)" }}
          />
          <span>{row.name}</span>
        </button>
      </td>
      <td className="py-3 px-3.5 align-top">
        <div className="flex items-center gap-1.5">
          <code className="text-xs text-[#9a95a8] bg-[#000000] border border-[#201f24] rounded-md px-2 py-1 whitespace-nowrap">
            {row.code}
          </code>
          <CopyButton code={row.code} />
        </div>
      </td>
      <td className={"py-3 px-3.5 align-top text-[13px] text-[#c4c8d0] " + (expanded ? "" : "hidden md:table-cell")}>
        {row.desc || <span className="text-[#5c5768]">—</span>}
      </td>
      <td className={"py-3 px-3.5 align-top text-[13px] text-[#c4c8d0] " + (expanded ? "" : "hidden md:table-cell")}>
        {row.reason || <span className="text-[#5c5768]">—</span>}
      </td>
    </tr>
  );
}

// ============================================================================
// Conversor FiveM -> Aim Lab / Kovaaks
// Lógica portada 1:1 do bot de Discord (main.py): tabela real de DPI -> 360°
// Distance (com sensibilidade 0 no FiveM) + fatores de multiplicação por
// sensibilidade do FiveM, com interpolação linear para valores intermediários.
// ============================================================================

// Tabela real: DPI -> 360 Distance (sensi 0 no FiveM)
const DPI_DISTANCE_TABLE = {
  50: 557.417, 100: 278.708, 150: 185.806, 200: 139.354, 250: 111.483,
  300: 92.903, 350: 79.631, 400: 69.677, 450: 62.935, 500: 55.742,
  550: 50.674, 600: 46.451, 650: 42.878, 700: 39.815, 750: 37.161,
  800: 34.839, 850: 32.789, 900: 30.968, 950: 29.338, 1000: 27.871,
  1050: 26.544, 1100: 25.337, 1150: 24.236, 1200: 23.226, 1250: 22.297,
  1300: 21.439, 1350: 20.645, 1400: 19.908, 1450: 19.221, 1500: 18.581,
  1550: 17.981, 1600: 17.419, 1650: 16.891, 1700: 16.395, 1750: 15.926,
  1800: 15.484, 1850: 15.065, 1900: 14.669, 1950: 14.293, 2000: 13.935,
  2050: 13.596, 2100: 13.272, 2150: 12.963, 2200: 12.669, 2250: 12.387,
  2300: 12.118, 2350: 11.86, 2400: 11.613, 2450: 11.376, 2500: 11.148,
  2550: 10.93, 2600: 10.72,
};

const MULTIPLICATION_FACTORS = {
  "-50": 5.887, "-40": 2.978, "-30": 1.994, "-25": 1.709, "-20": 1.498,
  "-10": 1.199, "0": 1.0, "10": 0.858, "20": 0.751, "30": 0.667,
  "40": 0.601, "50": 0.547,
};

// Interpolação linear entre os pontos conhecidos de sensibilidade do FiveM
function interpolateFactor(sensi) {
  const keys = Object.keys(MULTIPLICATION_FACTORS).map(Number).sort((a, b) => a - b);
  if (sensi < keys[0] || sensi > keys[keys.length - 1]) return null;
  for (let i = 0; i < keys.length - 1; i++) {
    const lower = keys[i];
    const upper = keys[i + 1];
    if (sensi >= lower && sensi <= upper) {
      const lowerVal = MULTIPLICATION_FACTORS[String(lower)];
      const upperVal = MULTIPLICATION_FACTORS[String(upper)];
      return lowerVal + ((sensi - lower) * (upperVal - lowerVal)) / (upper - lower);
    }
  }
  return null;
}

// Retorna a distância 360° (cm) equivalente para Aim Lab/Kovaaks, ou null se
// o DPI não está na tabela ou a sensibilidade está fora do intervalo válido.
function calcularDistanceFiveM(dpi, fivemSensi) {
  const baseDistance = DPI_DISTANCE_TABLE[dpi];
  if (baseDistance === undefined) return null;
  let factor = MULTIPLICATION_FACTORS[String(fivemSensi)];
  if (factor === undefined) factor = interpolateFactor(fivemSensi);
  if (factor === null || factor === undefined) return null;
  return Math.round(baseDistance * factor * 100000) / 100000;
}

const FIVEM_VALID_DPIS = Object.keys(DPI_DISTANCE_TABLE).map(Number).sort((a, b) => a - b);
const FIVEM_SENSI_MIN = -50;
const FIVEM_SENSI_MAX = 50;

const KVK_HUB_SECTIONS = [
  {
    id: "themes",
    title: "Temas",
    description: "Interfaces e paletas de cores customizadas pra deixar o KovaaK's com a sua cara.",
    url: "https://kvk-hub.app/themes",
    accent: "#a855f7",
  },
  {
    id: "crosshairs",
    title: "Crosshairs",
    description: "Miras customizadas feitas pela comunidade, prontas pra importar.",
    url: "https://kvk-hub.app/crosshairs",
    accent: "#c084fc",
  },
  {
    id: "sounds",
    title: "Sons de Hit",
    description: "Pacotes de som de acerto (hit sound) pra dar mais feedback nos seus tiros.",
    url: "https://kvk-hub.app/sounds",
    accent: "#7c3aed",
  },
];

const ACCEL_TOOLS = [
  {
    id: "rawaccel",
    name: "RawAccel",
    url: "https://rawaccel.net/",
    accent: "#a855f7",
    description:
      "Driver de mouse open-source que aplica aceleração (ou remove aceleração indesejada) diretamente no nível do sistema, antes de o jogo receber o input. Usado por quem quer um comportamento de mira mais consistente ou personalizado, independente do que o jogo oferece nativamente.",
    configs: [
      { id: "rawaccel-800", label: "800 DPI", image: "/images/rawaccel/rawaccel-800.png" },
      { id: "rawaccel-1600-a", label: "1600 DPI", image: "/images/rawaccel/rawaccel-1600-a.png" },
      { id: "rawaccel-1600-b", label: "1600 DPI (alternativa)", image: "/images/rawaccel/rawaccel-1600-b.png" },
      { id: "rawaccel-1600-c", label: "1600 DPI (alternativa 2)", image: "/images/rawaccel/rawaccel-1600-c.png" },
    ],
  },
  {
    id: "interaccel",
    name: "InterAccel",
    url: "https://github.com/KovaaK/InterAccel",
    accent: "#c084fc",
    description:
      "Ferramenta focada em replicar a curva de aceleração usada dentro do próprio KovaaK's, permitindo levar essa mesma sensação de mira pra fora do jogo (ex: no desktop ou em outros títulos).",
    configs: [
      { id: "interaccel-1600-a", label: "1600 DPI", image: "/images/interaccel/interaccel-1600-a.png" },
      { id: "interaccel-1600-b", label: "1600 DPI (alternativa)", image: "/images/interaccel/interaccel-1600-b.png" },
    ],
  },
];

const ROTINA_ITEMS = [
  {
    n: 1,
    name: "Teste de Detecção Avançado",
    desc: "Este é um teste de percepção. Eu o utilizo para determinar meu tempo de reação antes de iniciar outras tarefas. Ele me ajuda a verificar se estou melhorando meu tempo de reação.",
    link: "https://humanbenchmark.com/tests/reactiontime",
  },
  {
    n: 2,
    name: "Velocidade de Decisão",
    desc: "Esta é uma tarefa cognitiva. Ela ajuda você a tomar decisões mais rápidas durante o treinamento e no jogo. Não é obrigatória e você pode pular esta tarefa da lista de reprodução, se quiser.",
  },
  {
    n: 3,
    name: "PentaKill Standard",
    desc: "Este é um desafio de simulação, então não ajudará a melhorar sua pontuação. No entanto, o PentaKill é ótimo para praticar a seleção de tiros, algo com que a maioria das pessoas tem dificuldade.",
  },
  {
    n: 4,
    name: "Spidershot Speed",
    desc: "Agora, vamos ao que interessa. O Spidershot Speed é, na minha opinião, um dos melhores desafios do jogo para desenvolver velocidade em flicks longos. Você decide se faz o desafio de Velocidade primeiro ou o de Precisão primeiro.",
  },
  {
    n: 5,
    name: "Velocidade de Microshot",
    desc: "O Microshot Speed ajuda você a desenvolver a velocidade necessária para os micro-flicks que você precisará usar nos jogos. Certifique-se de incluí-lo em seu treinamento.",
  },
  {
    n: 6,
    name: "Precisão no Spidershot",
    desc: "O Spidershot Precision ajuda a desenvolver a memória muscular para movimentos amplos, mas, ao contrário do Spidershot Speed, a precisão diminui à medida que o objeto se torna mais preciso. Isso significa que a precisão é mais importante do que a velocidade em jogos reais, então você deve se concentrar na precisão em vez da velocidade. Não se preocupe se seu tempo de reação for muito lento. Concentrar-se na precisão acabará por torná-lo mais rápido. Certifique-se de incluí-la em seu treinamento.",
  },
  {
    n: 7,
    name: "Precisão em Microdisparos",
    desc: "Desenvolva a precisão em microdisparos. Incorpore-os ao seu treinamento.",
  },
  {
    n: 8,
    name: "StrafeTrack Ultimate",
    desc: "Agora vamos analisar o aspecto de rastreamento da mira. Esta tarefa é fácil para começar, pois o objeto se move em linha reta em frente aos seus olhos. Como esta tarefa não exige muito movimento das mãos, comece por aqui para praticar o rastreamento (Tracking). Certifique-se de incluí-la em seu treinamento.",
  },
  {
    n: 9,
    name: "CircleTrack Ultimate",
    desc: "Um nível acima do StrafeTrack, o CircleTrack exige movimentos amplos das mãos conforme os objetos se movem. Se você tem baixa sensibilidade essa tarefa pode ser cansativa. No entanto, considero o CircleTrack superior ao StrafeTrack na maioria dos jogos, mas não deixe de praticar nenhum dos dois. Certifique-se de incluí-los no seu treinamento.",
  },
  {
    n: 10,
    name: "CircleShot Ultimate",
    desc: "CircleShot combina rastreamento, velocidade e precisão. São necessários três tiros para eliminar um alvo, mas ele se move de forma bastante aleatória. A velocidade é crucial para um rastreamento eficiente e para a taxa de eliminações por segundo (KPS), critérios essenciais para subir no ranking. Ao mesmo tempo, o jogo prioriza a precisão, já que o objetivo é alcançar a máxima acurácia. Certifique-se de incorporá-lo ao seu treinamento.",
  },
  {
    n: 11,
    name: "SpiderShot Ultimate",
    desc: 'Este desafio vai consolidar tudo o que você aprendeu nos dez desafios anteriores. Os alvos variam de tamanho, combinando velocidade e precisão, daí o nome "Ultimate". Não deixe de incluí-lo no seu treinamento.',
  },
  {
    n: 12,
    name: "Microshot Ultimate",
    desc: "Termine o seu dia com este desafio e incorpore-o ao seu treino.",
  },
  {
    n: 13,
    name: "Microflex Standard",
    desc: "Tanto o Spidershot quanto o Microshot são bons, mas têm um problema fundamental. Eles conseguem memorizar onde o objeto central vai aparecer, então focam no piloto automático. Isso não é muito útil em situações reais de jogo. É por isso que o Microflex é melhor para treinar reflexos rápidos. Os objetos aparecem aleatoriamente na tela e permanecem por um curto período, então você precisa ser rápido e preciso. Certifique-se de incluí-lo no seu treinamento.",
  },
  {
    n: 14,
    name: "Sixshot Ultimate",
    desc: "Os objetos aqui são muito pequenos, então é necessária uma precisão extrema para alcançar uma boa pontuação. Este desafio exigirá um tempo de reação significativamente mais rápido do que os outros desafios, mas não desanime. Desenvolva a precisão primeiro e, em seguida, aumente a velocidade gradualmente. Certifique-se de incorporar isso ao seu treinamento.",
  },
  {
    n: 15,
    name: "Spidershot180 Ultimate",
    desc: "Este desafio foi projetado para treinar o giro de 180 graus. No entanto, ele tem uma falha, pois nem sempre resulta em um giro de 180 graus bem-sucedido. Criei uma publicação separada sobre um design melhor para o Spidershot180. Eu pessoalmente não o uso porque consigo fazer o giro de 180 graus muito bem, mas o recomendo se você estiver começando a treinar sua mira.",
  },
];

function RotinaDiaria() {
  return (
    <div>
      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 mb-6">
        <h2 className="text-[17px] font-bold m-0 mb-1">Rotina</h2>
        <p className="text-[#5c5768] text-[13px] m-0">
          Ordem sugerida de tarefas e desafios pra montar a sua sessão de treino, do aquecimento até o fim do dia.
        </p>
      </div>

      <div className="flex flex-col gap-3">
        {ROTINA_ITEMS.map((item) => (
          <div
            key={item.n}
            className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-4 flex gap-3.5"
          >
            <div
              className="flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold"
              style={{ background: "#a855f729", border: "1px solid #a855f7", color: "#f1ecff" }}
            >
              {item.n}
            </div>
            <div className="flex flex-col gap-1.5 min-w-0">
              <h3 className="text-[14px] font-bold m-0 text-[#f1ecff]">{item.name}</h3>
              <p className="text-[13px] text-[#c4c8d0] m-0">{item.desc}</p>
              {item.link && (
                <a
                  href={item.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 self-start mt-1 bg-[#a855f7]/[0.15] border border-[#a855f7] text-[#f1ecff] rounded-md px-3 py-1.5 text-xs font-semibold no-underline hover:bg-[#a855f7]/[0.25] transition-colors"
                >
                  Abrir teste <ArrowRight size={13} />
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const AIMLAB_MAPS = [
  {
    id: "map-1",
    label: "Mapa de treino",
    note: "",
    url: "https://steamcommunity.com/sharedfiles/filedetails/?id=2201905733",
  },
  {
    id: "map-2",
    label: "Treino Iniciante",
    note: "Indicado pra quem tá começando.",
    url: "https://go.aimlab.gg/v1/redirects?link=aimlab%3A%2F%2Fworkshop%3Fid%3D2794448701%26source%3D45A852C905DC1F95&link=steam%3A%2F%2Frungameid%2F714010",
  },
  {
    id: "map-3",
    label: "Aquecimento",
    note: "Indicado pra aquecer antes de jogar.",
    url: "https://go.aimlab.gg/v1/redirects?link=aimlab%3A%2F%2Fworkshop%3Fid%3D2300727238%26source%3D45A852C905DC1F95&link=steam%3A%2F%2Frungameid%2F714010",
  },
];

function AimlabMaps() {
  return (
    <div>
      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 mb-6">
        <h2 className="text-[17px] font-bold m-0 mb-1">Aimlab</h2>
        <p className="text-[#5c5768] text-[13px] m-0">
          Mapas de treino do Aim Lab / Steam Workshop pra baixar e incluir na sua rotina.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {AIMLAB_MAPS.map((map) => (
          <div
            key={map.id}
            className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-4 flex flex-col gap-2"
          >
            <div className="font-bold text-[14px] text-[#f1ecff]">{map.label}</div>
            {map.note && <div className="text-[13px] text-[#c4c8d0]">{map.note}</div>}
            <a
              href={map.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 self-start mt-1 bg-[#a855f7]/[0.15] border border-[#a855f7] text-[#f1ecff] rounded-md px-3 py-1.5 text-xs font-semibold no-underline hover:bg-[#a855f7]/[0.25] transition-colors"
            >
              Abrir mapa <ArrowRight size={13} />
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}

const TRACKING_MAPS = [
  {
    "name": "Tracking (Valorant)",
    "code": "KovaaKsEnragingPeriwinkleDrop",
    "desc": "Uma combinação de tracking reativo e preciso.",
    "reason": "Valorant é um jogo de reagir a alguém que dá peek, que está se movendo, ler esse movimento e ajustar a mira à cabeça. Tracking é reagir à mudança de direção do alvo, ler o movimento e ajustar a mira à cabeça. Parece bem parecido, e tracking parece ser a forma mais eficiente de treinar isso, por ser contínuo."
  },
  {
    "name": "Pure G Valorant Suppliment",
    "code": "KovaaKsTagging90Doublepump",
    "desc": "Basicamente o tracking reativo do 'Voltaics master fundamentals'.",
    "reason": "Feita para ser jogada em ordem aleatória, e só completada se você planeja fazer uma sessão longa da rotina PureG Valorant. Senão, jogue por uns dez ou quinze minutos."
  },
  {
    "name": "Tracking Perfection",
    "code": "KovaaKsBuffingPeachFlash",
    "desc": "Cenários de tracking de dificuldade média e fácil.",
    "reason": "Foco na técnica de tracking."
  },
  {
    "name": "Val Track West Proter Easy 2",
    "code": "KovaaKsChallengingTanSentinel",
    "desc": "Alguns cenários de tracking preciso.",
    "reason": "Treina a habilidade de fazer movimentos precisos com os dedos."
  },
  {
    "name": "Easy General Tracking West Proter",
    "code": "KovaaKsImpactingJebaitedBuy",
    "desc": "Cenários fáceis de tracking.",
    "reason": "Feita para ajudar iniciantes em aim training a aprender tracking."
  },
  {
    "name": "Psev Small Tracking",
    "code": "KovaaKsNerfingCapturedController",
    "desc": "Cenários pequenos de tracking.",
    "reason": "Ajuda a aprender a fazer tracking de alvos."
  },
  {
    "name": "Tracking Val",
    "code": "KovaaKsKillstreakingIndigoGod",
    "desc": "Cenários de tracking.",
    "reason": "Ajuda a reagir a alvos e a ter controle preciso."
  },
  {
    "name": "Smooth Tracking",
    "code": "KovaaKsCampingMiniAfk",
    "desc": "Cenários suaves de tracking.",
    "reason": "Aprenda o básico de tracking."
  },
  {
    "name": "Tracking Basic",
    "code": "KovaaKsChattingNastyNuns",
    "desc": "Cenários de tracking.",
    "reason": "Aprenda a fazer tracking."
  },
  {
    "name": "Tracking Val 25",
    "code": "KovaaKsAdventuringWetFlashbang",
    "desc": "Uma rotina pesada de tracking preciso.",
    "reason": "Melhora o controle preciso."
  },
  {
    "name": "2 Hours Slight Edit",
    "code": "KovaaKsAscendingViscousNano",
    "desc": "Um pouco mais focada em tracking.",
    "reason": ""
  },
  {
    "name": "VPD",
    "code": "KovaaKsFlankingDandelionMain",
    "desc": "Aprenda a mirar em jogos mais voltados a tracking.",
    "reason": ""
  },
  {
    "name": "Relaxed Tracking",
    "code": "KovaaKsNamedroppingDesertsandNuns",
    "desc": "Cenários de tracking.",
    "reason": ""
  },
  {
    "name": "25 Min Val Tracking Hard",
    "code": "KovaaKsScreamingClearedCashdrop",
    "desc": "Tracking preciso para beneficiar jogadores de Valorant.",
    "reason": ""
  }
];

function Tracking() {
  return (
    <div>
      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 mb-6">
        <h2 className="text-[17px] font-bold m-0 mb-1">Tracking</h2>
        <p className="text-[#5c5768] text-[13px] m-0">
          Tudo sobre a categoria de tracking: o que é, as subcategorias (Control, Precise, Reactive), como gerenciar tensão, e os mapas pra treinar.
        </p>
      </div>

      <div className="flex flex-col gap-4 mb-8">
        <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5">
          <h3 className="text-[15px] font-bold m-0 mb-2 text-[#f1ecff]">1. O que é Tracking?</h3>
          <p className="text-[13px] text-[#c4c8d0] m-0 leading-relaxed">
            Tracking é uma categoria fundamental quando falamos de mira, que no total se divide em 3 (três) subcategorias: Control, Precise e Reactive. Tracking é uma categoria que consiste em mirar no alvo sem tirar a sua mira dele, assim seguindo/rastreando o alvo, tal qual o nome sugere. Nessa categoria temos dois tipos de alvos como base: Esfera e o Cilindro, com isso em mente, dá pra entender melhor as subcategorias a seguir.
          </p>
        </div>

        <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5">
          <h3 className="text-[15px] font-bold m-0 mb-2 text-[#f1ecff]">2. Precise Tracking</h3>
          <p className="text-[13px] text-[#c4c8d0] m-0 leading-relaxed">
            Precise Tracking é uma das categorias principais quando falamos sobre tracking, mas em precise no geral se define com a base de mover o seu mouse na mesma velocidade que a do bot sem tirar a mira dele.
          </p>
        </div>

        <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5">
          <h3 className="text-[15px] font-bold m-0 mb-2 text-[#f1ecff]">3. Gerenciando a tensão no tracking</h3>
          <div className="flex flex-col gap-3 text-[13px] text-[#c4c8d0] leading-relaxed">
            <p className="m-0">
              Uma ferramenta importante para o rastreamento reativo é a tensão do braço/punho/dedos para aumentar a reatividade. O conhecimento comum diz que a tensão durante o rastreamento é o anticristo da reatividade e não deve ser feita por nenhum motivo, caso contrário, destruirá sua reatividade e fará com que você mire como alguém com Parkinson. Entretanto, nem sempre é esse o caso.
            </p>
            <p className="m-0">
              O tensionamento é uma ferramenta com um tempo ativo curto e um longo tempo de reinicialização/resfriamento entre os usos. É um reforço temporário da reatividade ao custo do alcance e da suavidade do movimento motor fino. O tensionamento se destaca em situações em que os strafes do jogador são rápidos, mas previsíveis, mas é prejudicial se usado em excesso em um alvo que alterna entre strafes longos e curtos aleatoriamente. Idealmente, você não deve usar a tensão o tempo todo e ela deve ser usada como último recurso se você não puder combinar a velocidade e reagir adequadamente às strafes do bot/jogador. Conforme estabelecemos, você deve testar/praticar os limites de quanto pode tensionar antes de atingir uma perda perceptível de suavidade. A partir daí, você pode estabelecer um limite rígido de quanto/por quanto tempo pode tensionar e aprender a estabelecer um orçamento de tensionamento.
            </p>
            <p className="m-0">
              Usando qualquer meio de treinamento que considere adequado, primeiro pratique o rastreamento sem usar nenhuma tensão no braço conscientemente no início e, em seguida, pratique com tensão consciente novamente e observe o quanto você consegue fazer antes de experimentar um fenômeno chamado lockout.
            </p>
            <div className="pl-4 border-l-2 border-[#201f24] flex flex-col gap-2">
              <p className="m-0">
                <b className="text-[#f1ecff]">1.</b> O principal requisito é ter orçamento de tensão suficiente para o engajamento que você vai realizar sem entrar em bloqueio. O próximo requisito depende do engajamento em que você vai se envolver. Se o alvo fizer strafes rápidos de forma previsível durante lutas prolongadas, tensione levemente o pulso para preservar mais suavidade no braço/dedos no caso de um movimento vertical e só aumente a tensão se sentir que está fora do ritmo para corrigir. Se o alvo fizer uma longa estratificação por um período prolongado e você acreditar que o bot mudará de direção muito em breve, tensione apenas o braço e relaxe os dedos e o pulso para acelerar/desacelerar o movimento suave do cursor. Se o alvo mudar de direção e fizer uma longa trajetória e sua correspondência de velocidade estiver fora do ritmo, não faça nenhuma tensão. É melhor readquirir suavemente do que ficar tenso e arruinar a suavidade em um alvo fácil.
              </p>
              <p className="m-0">
                <b className="text-[#f1ecff]">2.</b> Tenha em mente que essa é uma diretriz geral e que há outros fatores, como tecnologia/sistemas de movimento em jogos diferentes, se a desaceleração/aceleração do movimento do jogador é instantânea ou não, a mudança do modelo do jogador — especialmente em Overwatch, é muito mais pronunciada do que em jogos como o Apex, em que os modelos dos jogadores têm desaceleração e não mudam tanto, a menos que você encontre jogadores com movimento configurado que fazem montagens que duas pessoas verão no Twitter e que, em geral, têm uma visão ruim do equilíbrio. A tensão NÃO deve ser empregada, a menos que seja necessária em uma situação de aperto que atenda ao que foi descrito acima. Você deve praticar o rastreamento sem nenhuma tensão no início, pois isso destruirá o movimento motor fino, a menos que você equilibre isso com treinamento/cenários de suavidade, o que pode ser necessário mais tarde em um cenário/luta.
              </p>
            </div>
          </div>
        </div>

        <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5">
          <h3 className="text-[15px] font-bold m-0 mb-2 text-[#f1ecff]">4. Control Tracking</h3>
          <p className="text-[13px] text-[#c4c8d0] m-0 mb-3 leading-relaxed">
            Control Tracking, essa categoria "recente" apareceu nos benchmarks atuais da Voltaic S5 no KovaaK's, mas ela é bem semelhante a cenários de Controlsphere e Whisphere que temos por aí. Esses cenários do benchmark possuem um certo padrão de movimento assim como todos os mapas de tracking, no entanto ele pode fazer os 5 (cinco) seguintes movimentos: suponha que sua mira esteja vindo da diagonal esquerda, neste momento o bot pode fazer 5 (cinco) movimentos possíveis como os descritos na imagem e 1 (um) lado em verde, que indica o mais provável lado que irá percorrer durante o percurso, após um certo tempo ele fará os outros 5 (cinco) possíveis lados novamente, tudo isso com movimentos de forma linear (seguindo linhas) e evasivos (às vezes mudando de direção) mesmo que pouco. Neste caso você precisará gerenciar sua tensão — no tópico acima você encontra um guia sobre o assunto. Ainda sobre os cenários de Control Tracking, você usará todo o seu braço para seguir o bot da melhor forma possível, basta saber gerenciar a tensão do seu braço para usar diferentes partes dele em cada situação: ênfase nos dedos para micro ajustes e correções leves, uso do braço para estender o movimento de seguir o bot na diagonal e horizontal.
          </p>
          <ZoomableImage
            src="/images/tracking/control-tracking-strafes.png"
            alt="Diagrama dos possíveis strafes do bot no Control Tracking"
            className="w-full max-w-xl rounded-md border border-[#201f24]"
          />
        </div>

        <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5">
          <h3 className="text-[15px] font-bold m-0 mb-2 text-[#f1ecff]">5. Reactive Tracking</h3>
          <p className="text-[13px] text-[#c4c8d0] m-0 leading-relaxed">
            Reactive é basicamente uma categoria que tem vários poréns, pois o aim trainer aborda de uma maneira diferente a reatividade que vemos nos jogos populares como Overwatch, Apex Legends e Quake. Isso porque o bot no aim trainer segue padrões de movimentos dash e blink (dash seria um movimento de arrancada e blink um "teletransporte"), enquanto um jogador se movimenta com strafes e dodges, que tendem a ser muito menos previsíveis. Consequentemente, é mais difícil de ler e reagir, no entanto vamos falar sobre o aim trainer em específico. No aim trainer, cenários de reactive possuem um padrão que pode ser notado onde o bot faz movimentos longos e depois curtos, como um leve dash para o lado. Conforme você avança no cenário ele pode alternar as distâncias ficando mais próximo ou mais distante do jogador. Nesses casos basta apenas saber alternar a velocidade do movimento do braço junto com a do bot, enquanto executa leves correções após o movimento de dash ou blink: "sem flicks". Apenas um movimento "fechado" ou curto (close), a fim de minimizar o risco de errar a mira no bot, com aplicação mínima de tensão, assim evitando tremores.
          </p>
        </div>
      </div>

      <div className="pt-2">
        <h3 className="text-[15px] font-bold m-0 mb-3 text-[#f1ecff]">Mapas de treino de Tracking</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TRACKING_MAPS.map((row, i) => (
            <div
              key={row.code + "-" + i}
              className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-4 flex flex-col gap-2"
            >
              <div className="font-bold text-[14px]">{row.name}</div>
              <div className="flex items-center gap-1.5">
                <code className="text-xs text-[#9a95a8] bg-[#000000] border border-[#201f24] rounded-md px-2 py-1 truncate">
                  {row.code}
                </code>
                <CopyButton code={row.code} />
              </div>
              {row.desc && <div className="text-[13px] text-[#c4c8d0]">{row.desc}</div>}
              {row.reason && <div className="text-xs text-[#5c5768]">{row.reason}</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SensitivityMatcher() {
  return (
    <div>
      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 mb-6">
        <h2 className="text-[17px] font-bold m-0 mb-1">Sensitivity Matcher</h2>
        <p className="text-[#5c5768] text-[13px] m-0">
          Ferramenta oficial da KovaaK's pra igualar sua sensibilidade entre o jogo e o aim trainer, com um tutorial em vídeo mostrando como converter.
        </p>
      </div>

      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 flex flex-col gap-3 mb-6">
        <div className="flex items-center gap-2.5">
          <span
            className="w-2.5 h-2.5 rounded-[3px] flex-shrink-0"
            style={{ background: "#a855f7", boxShadow: "0 0 14px #a855f799" }}
          />
          <h3 className="text-[15px] font-bold m-0 text-[#f1ecff]">KovaaK's Sensitivity Matcher</h3>
        </div>
        <p className="text-[13px] text-[#c4c8d0] m-0">
          Ferramenta oficial pra calcular e igualar sua sensibilidade real entre o seu jogo principal e o KovaaK's / Aim Lab, mantendo a mesma sensação de mira.
        </p>
        <a
          href="https://www.kovaak.com/sensitivity-matcher/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 self-start bg-[#a855f7]/[0.15] border border-[#a855f7] text-[#f1ecff] rounded-md px-3 py-1.5 text-xs font-semibold no-underline hover:bg-[#a855f7]/[0.25] transition-colors"
        >
          Baixar Sensitivity Matcher <ArrowRight size={13} />
        </a>
      </div>

      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 flex flex-col gap-3">
        <div className="flex items-center gap-2.5">
          <span
            className="w-2.5 h-2.5 rounded-[3px] flex-shrink-0"
            style={{ background: "#c084fc", boxShadow: "0 0 14px #c084fc99" }}
          />
          <h3 className="text-[15px] font-bold m-0 text-[#f1ecff]">Tutorial: como converter sua sensibilidade</h3>
        </div>
        <p className="text-[13px] text-[#c4c8d0] m-0">
          Vídeo mostrando o passo a passo de como usar o Sensitivity Matcher pra converter sua sensibilidade corretamente.
        </p>
        <a
          href="https://www.youtube.com/watch?v=xjbNQsLBpGU"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 self-start bg-[#c084fc]/[0.15] border border-[#c084fc] text-[#f1ecff] rounded-md px-3 py-1.5 text-xs font-semibold no-underline hover:bg-[#c084fc]/[0.25] transition-colors"
        >
          Assistir tutorial <ArrowRight size={13} />
        </a>
      </div>
    </div>
  );
}

function AccelTools() {
  return (
    <div>
      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 mb-6">
        <h2 className="text-[17px] font-bold m-0 mb-1">RawAccel & InterAccel</h2>
        <p className="text-[#5c5768] text-[13px] m-0">
          Ferramentas de aceleração de mouse pra quem quer ajustar o comportamento da mira fora das opções padrão do jogo.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {ACCEL_TOOLS.map((tool) => (
          <div key={tool.id} className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 flex flex-col gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className="w-2.5 h-2.5 rounded-[3px] flex-shrink-0"
                style={{ background: tool.accent, boxShadow: `0 0 14px ${tool.accent}99` }}
              />
              <h3 className="text-[15px] font-bold m-0 text-[#f1ecff]">{tool.name}</h3>
            </div>
            <p className="text-[13px] text-[#c4c8d0] m-0">{tool.description}</p>
            <a
              href={tool.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 self-start bg-[#a855f7]/[0.15] border border-[#a855f7] text-[#f1ecff] rounded-md px-3 py-1.5 text-xs font-semibold no-underline hover:bg-[#a855f7]/[0.25] transition-colors"
            >
              Baixar {tool.name} <ArrowRight size={13} />
            </a>

            <div className="mt-2 pt-3 border-t border-[#201f24]">
              <div className="text-xs text-[#5c5768] font-semibold mb-2">Configs</div>
              <div className="flex flex-col gap-2">
                {tool.configs.map((cfg) => (
                  <div
                    key={cfg.id}
                    className="bg-[#000000] border border-[#201f24] rounded-[9px] p-3"
                  >
                    <div className="text-xs text-[#9a95a8] font-semibold mb-2">{cfg.label}</div>
                    <ZoomableImage
                      src={cfg.image}
                      alt={`${tool.name} - ${cfg.label}`}
                      className="w-full rounded-md border border-[#201f24]"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ThemesResources() {
  return (
    <div>
      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 mb-6">
        <h2 className="text-[17px] font-bold m-0 mb-1">Temas & Recursos</h2>
        <p className="text-[#5c5768] text-[13px] m-0">
          Temas, crosshairs e sons de hit para o KovaaK's, feitos e mantidos pela comunidade no{" "}
          <a
            href="https://kvk-hub.app/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#c084fc] underline hover:text-[#f1ecff]"
          >
            KVK-HUB
          </a>
          . Cada criador mantém os próprios arquivos e créditos, então os downloads acontecem direto na fonte original.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {KVK_HUB_SECTIONS.map((s) => (
          <a
            key={s.id}
            href={s.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 flex flex-col gap-2.5 no-underline hover:border-[#a855f7] transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <span
                className="w-2.5 h-2.5 rounded-[3px] flex-shrink-0"
                style={{ background: s.accent, boxShadow: `0 0 14px ${s.accent}99` }}
              />
              <h3 className="text-[15px] font-bold m-0 text-[#f1ecff]">{s.title}</h3>
            </div>
            <p className="text-[13px] text-[#c4c8d0] m-0">{s.description}</p>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9a95a8] group-hover:text-[#f1ecff] mt-1">
              Explorar no KVK-HUB <ArrowRight size={13} />
            </span>
          </a>
        ))}
      </div>

      <p className="text-[#5c5768] text-xs mt-5">
        Esses links levam pra fora deste site. Os temas, crosshairs e sons continuam sendo propriedade de quem os criou.
      </p>
    </div>
  );
}

function SensitivityConverter() {
  const [dpi, setDpi] = useState("1600");
  const [fivemSensi, setFivemSensi] = useState("0");
  const [copied, setCopied] = useState(false);

  const dpiNum = parseInt(String(dpi).replace(/[^\d-]/g, ""), 10);
  const sensiNum = parseFloat(String(fivemSensi).replace(",", "."));

  const dpiValid = !Number.isNaN(dpiNum) && DPI_DISTANCE_TABLE[dpiNum] !== undefined;
  const sensiValid = !Number.isNaN(sensiNum) && sensiNum >= FIVEM_SENSI_MIN && sensiNum <= FIVEM_SENSI_MAX;

  const result = useMemo(() => {
    if (!dpiValid || !sensiValid) return null;
    return calcularDistanceFiveM(dpiNum, sensiNum);
  }, [dpiValid, sensiValid, dpiNum, sensiNum]);

  function handleCopy() {
    if (result === null) return;
    const text = result.toFixed(5);
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).catch(() => {});
    } else {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.left = "-1000px";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }

  return (
    <div>
      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 mb-6">
        <h2 className="text-[17px] font-bold m-0 mb-1">Conversor FiveM → Aim Lab / Kovaaks</h2>
        <p className="text-[#5c5768] text-[13px] m-0 mb-4">
          Calcule a distância 360° (cm) equivalente no Aim Lab/Kovaaks a partir do seu DPI e da sua sensibilidade do FiveM, pra manter a mesma sensação de mira dentro e fora do jogo.
        </p>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs text-[#9a95a8] font-semibold">DPI do mouse</span>
            <select
              value={DPI_DISTANCE_TABLE[dpiNum] !== undefined ? dpiNum : ""}
              onChange={(e) => setDpi(e.target.value)}
              className="w-full bg-[#000000] border border-[#201f24] text-[#f1ecff] rounded-[9px] py-2.5 px-3 text-sm outline-none focus:border-[#a855f7] transition-colors"
            >
              <option value="" disabled>Selecione o DPI</option>
              {FIVEM_VALID_DPIS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs text-[#9a95a8] font-semibold">Sensibilidade do FiveM</span>
            <input
              type="text"
              inputMode="decimal"
              value={fivemSensi}
              onChange={(e) => setFivemSensi(e.target.value)}
              placeholder="Ex: -25"
              className="w-full bg-[#000000] border border-[#201f24] text-[#f1ecff] rounded-[9px] py-2.5 px-3 text-sm outline-none focus:border-[#a855f7] transition-colors"
            />
          </label>
        </div>

        {!sensiValid && fivemSensi !== "" && (
          <p className="text-[#ff6b6b] text-xs mt-3 mb-0">
            A sensibilidade do FiveM precisa estar entre {FIVEM_SENSI_MIN} e {FIVEM_SENSI_MAX}.
          </p>
        )}
      </div>

      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="text-xs text-[#9a95a8] font-semibold mb-1">Distância 360° (Aim Lab/Kovaaks)</div>
          <div className="text-[26px] font-extrabold text-[#f1ecff]">
            {result !== null ? `${result} cm` : "—"}
          </div>
        </div>
        <button
          onClick={handleCopy}
          disabled={result === null}
          className="inline-flex items-center gap-1.5 bg-transparent border border-[#201f24] text-[#9a95a8] rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer hover:text-[#f1ecff] hover:border-[#a855f7] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "Copiado" : "Copiar valor"}
        </button>
      </div>

      <p className="text-[#5c5768] text-xs mt-4">
        Baseado nos dados reais do Kovaaks: uma tabela de DPI → distância 360° (com sensibilidade 0 no FiveM) é multiplicada por um fator específico da sua sensibilidade do FiveM, com interpolação linear para valores intermediários entre os pontos conhecidos.
      </p>
    </div>
  );
}

// ============================================================================
// Consultar Perfil — busca resultados reais do KovaaK's a partir do link
// da Steam do usuário, via a Edge Function "kovaaks-lookup" (Supabase).
//
// Fluxo: 1) cola o link da Steam -> resolve o perfil  2) escolhe um
// benchmark real numa grade  3) vê a tabela de cenários com os ranks
// PADRÃO do KovaaK's (Bronze/Silver/Gold/Platinum/Diamond/Master/
// Grandmaster), calculados a partir do score real e dos rank_maxes que a
// própria API do KovaaK's devolve.
// ============================================================================

// Lista de benchmarks reais — IDs e nomes confirmados a partir de respostas
// reais da API do KovaaK's (não são inventados). Para adicionar mais, basta
// incluir { id, label, author } aqui.
const KOVAAKS_KNOWN_BENCHMARKS = [
  { id: 84, label: "AIMERZ+ EASY S1", author: "wa11p1per the creator" },
  { id: 90, label: "AIMERZ+ HARD S1", author: "wa11p1per the creator" },
  { id: 71, label: "Temeski Tracking V2", author: "Temeski" },
  { id: 150, label: "Temeski Movement Tracking 4", author: "Temeski" },
  { id: 164, label: "Simple Tracking", author: "星川みつき" },
  { id: 194, label: "Shimmy Static Benchmarks", author: "shimmy" },
  { id: 227, label: "TSK Benchmarks", author: "tsk" },
  { id: 235, label: "Voltaic Benchmarks INT S4", author: "Shishigami" },
  { id: 85, label: "e1se Tracking", author: "DrUninstall" },
  { id: 138, label: "Mariflax Benchmarks", author: "MariFlax" },
];

// Ranks padrão do KovaaK's (No Rank + 19 tiers), na ordem que a própria API
// devolve no campo "ranks" da resposta de progresso de benchmark.
const KOVAAKS_DEFAULT_RANK_NAMES = [
  "No Rank", "Bronze I", "Bronze II", "Bronze III",
  "Silver I", "Silver II", "Silver III",
  "Gold I", "Gold II", "Gold III",
  "Plat I", "Plat II", "Plat III",
  "Diamond I", "Diamond II", "Diamond III",
  "Master I", "Master II", "Master III",
  "Grandmaster",
];

function getScenarioRankInfo(score, rankMaxes, apiRanks) {
  const s = Number(score) || 0;
  if (!Array.isArray(rankMaxes) || rankMaxes.length === 0) return null;

  let tierIdx = 0;
  for (let i = 0; i < rankMaxes.length; i++) {
    if (s >= rankMaxes[i]) tierIdx = i + 1;
  }

  const names = Array.isArray(apiRanks) && apiRanks.length
    ? apiRanks.map((r) => r?.name).filter(Boolean)
    : KOVAAKS_DEFAULT_RANK_NAMES;
  const colors = Array.isArray(apiRanks) && apiRanks.length
    ? apiRanks.map((r) => r?.color)
    : [];

  const prevMax = tierIdx > 0 ? rankMaxes[tierIdx - 1] : 0;
  const nextMax = rankMaxes[tierIdx] ?? null;
  const pct = nextMax != null
    ? Math.max(0, Math.min(100, ((s - prevMax) / (nextMax - prevMax)) * 100))
    : 100;

  return {
    name: names[tierIdx] || `Tier ${tierIdx}`,
    color: colors[tierIdx] || "#a855f7",
    pct,
    isMax: tierIdx >= rankMaxes.length,
  };
}

function KovaaksRankBar({ score, rankMaxes, apiRanks }) {
  const info = getScenarioRankInfo(score, rankMaxes, apiRanks);
  if (!info) return <span className="text-[#5c5768] text-xs">—</span>;

  return (
    <div className="flex flex-col gap-1 min-w-[130px]">
      <span
        className="text-[11px] font-bold"
        style={{ color: info.color && info.color.trim() ? info.color : "#c4c8d0" }}
      >
        {info.name}
      </span>
      <div className="h-1.5 rounded-full bg-[#201f24] overflow-hidden">
        <div
          className="h-full rounded-full"
          style={{
            width: `${info.pct}%`,
            background: info.isMax
              ? "linear-gradient(90deg, #f59e0b, #fbbf24)"
              : "linear-gradient(90deg, #7c3aed, #c084fc)",
          }}
        />
      </div>
    </div>
  );
}

function KovaaksBenchmarkGrid({ onSelect }) {
  const [filter, setFilter] = useState("");
  const [customId, setCustomId] = useState("");

  const filtered = KOVAAKS_KNOWN_BENCHMARKS.filter((b) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return b.label.toLowerCase().includes(q) || b.author.toLowerCase().includes(q);
  });

  function handleCustomSubmit(e) {
    e.preventDefault();
    const id = Number(customId.trim());
    if (Number.isFinite(id) && id > 0) onSelect(id);
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
        <h3 className="text-sm font-bold text-[#f1ecff] m-0">Escolha um benchmark</h3>
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#5c5768] pointer-events-none" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filtrar por nome ou autor…"
            className="bg-[#0c0c0e] border border-[#201f24] text-[#f1ecff] rounded-[8px] py-1.5 pl-7 pr-3 text-xs outline-none focus:border-[#a855f7] w-[220px]"
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 mb-3">
        {filtered.map((b) => (
          <button
            key={b.id}
            onClick={() => onSelect(b.id)}
            className="text-left bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-4 flex flex-col gap-1 hover:border-[#a855f7] hover:bg-[#131315] transition-colors cursor-pointer"
          >
            <div className="font-bold text-[14px] text-[#f1ecff]">{b.label}</div>
            <div className="text-xs text-[#5c5768]">por {b.author}</div>
          </button>
        ))}
        {filtered.length === 0 && (
          <div className="col-span-full text-center text-[#5c5768] text-sm py-6">
            Nenhum benchmark da lista bate com "{filter}".
          </div>
        )}
      </div>

      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-4">
        <div className="text-xs font-bold text-[#f1ecff] mb-1">Não achou o benchmark que procura?</div>
        <p className="text-[11.5px] text-[#5c5768] m-0 mb-3 leading-relaxed">
          O KovaaK's não tem uma lista pública com todos os benchmarks — mas cada um tem um ID
          numérico. Pra achar o de um benchmark específico, abra ele em{" "}
          <a
            href="https://kovaaks.com/kovaaks/benchmark-tracker"
            target="_blank"
            rel="noreferrer"
            className="text-[#a855f7] hover:underline"
          >
            kovaaks.com/kovaaks/benchmark-tracker
          </a>{" "}
          e olhe o número no final do link da página (ou abra o DevTools do navegador → aba
          Network → procure por "player-progress-rank-benchmark" e veja o parâmetro
          <code className="mx-1 bg-black/40 px-1 rounded">benchmarkId=</code>). Cole o número aqui:
        </p>
        <form onSubmit={handleCustomSubmit} className="flex gap-2 flex-wrap">
          <input
            type="text"
            inputMode="numeric"
            value={customId}
            onChange={(e) => setCustomId(e.target.value)}
            placeholder="Ex: 581"
            className="flex-1 min-w-[140px] bg-[#000000] border border-[#201f24] text-[#f1ecff] rounded-[8px] py-2 px-3 text-sm outline-none focus:border-[#a855f7]"
          />
          <button
            type="submit"
            disabled={!customId.trim()}
            className="inline-flex items-center gap-1.5 bg-[#201f24] text-[#f1ecff] rounded-[8px] px-3.5 py-2 text-xs font-semibold cursor-pointer hover:bg-[#2a2830] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Ver benchmark
          </button>
        </form>
      </div>
    </div>
  );
}

function KovaaksProfileLookup() {
  const [steamInput, setSteamInput] = useState("");
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [loadingBenchmark, setLoadingBenchmark] = useState(false);
  const [error, setError] = useState("");
  const [steamProfile, setSteamProfile] = useState(null);
  const [selectedBenchmarkId, setSelectedBenchmarkId] = useState(null);
  const [benchmarkResult, setBenchmarkResult] = useState(null);

  async function callLookup(benchmarkId) {
    const { data, error: fnError } = await supabase.functions.invoke("kovaaks-lookup", {
      body: { steamInput: steamInput.trim(), benchmarkId: benchmarkId || undefined },
    });
    if (fnError) throw fnError;
    if (data?.error) {
      throw new Error(
        data.error.startsWith("STEAM")
          ? "Não foi possível encontrar esse perfil da Steam. Confira o link e se ele está público."
          : "Não foi possível buscar os dados agora. Tente novamente em instantes."
      );
    }
    return data;
  }

  async function handleSearchProfile(e) {
    e.preventDefault();
    if (!steamInput.trim()) return;
    setLoadingProfile(true);
    setError("");
    setSteamProfile(null);
    setBenchmarkResult(null);
    setSelectedBenchmarkId(null);

    try {
      const data = await callLookup(null);
      setSteamProfile(data.steam);
    } catch (err) {
      console.error(err);
      setError(err.message || "Erro ao consultar o perfil. Tente novamente em instantes.");
    } finally {
      setLoadingProfile(false);
    }
  }

  async function handleSelectBenchmark(benchmarkId) {
    setSelectedBenchmarkId(benchmarkId);
    setLoadingBenchmark(true);
    setError("");
    setBenchmarkResult(null);

    try {
      const data = await callLookup(benchmarkId);
      setBenchmarkResult(data.benchmark);
    } catch (err) {
      console.error(err);
      setError(err.message || "Erro ao buscar o benchmark. Tente novamente em instantes.");
    } finally {
      setLoadingBenchmark(false);
    }
  }

  function handleBackToGrid() {
    setSelectedBenchmarkId(null);
    setBenchmarkResult(null);
    setError("");
  }

  const categories = benchmarkResult?.categories ? Object.entries(benchmarkResult.categories) : [];
  const selectedBenchmarkLabel =
    KOVAAKS_KNOWN_BENCHMARKS.find((b) => b.id === selectedBenchmarkId)?.label ||
    (selectedBenchmarkId != null ? `Benchmark #${selectedBenchmarkId}` : "");

  return (
    <div className="max-w-[980px] mx-auto">
      <div className="mb-6">
        <h2 className="text-xl font-bold m-0 mb-1.5">Consultar Perfil — KovaaK's</h2>
        <p className="text-[#9a95a8] text-sm m-0">
          Cole o link do seu perfil da Steam (ou seu SteamID64) para ver seus resultados reais de
          benchmark direto do KovaaK's.
        </p>
      </div>

      {!steamProfile && (
        <form onSubmit={handleSearchProfile} className="flex gap-2.5 flex-wrap mb-8">
          <input
            type="text"
            value={steamInput}
            onChange={(e) => setSteamInput(e.target.value)}
            placeholder="https://steamcommunity.com/id/seunome ou SteamID64"
            className="flex-1 min-w-[260px] bg-[#0c0c0e] border border-[#201f24] text-[#f1ecff] rounded-[9px] py-2.5 px-3.5 text-sm outline-none focus:border-[#a855f7] focus:bg-[#131315] transition-colors"
          />
          <button
            type="submit"
            disabled={loadingProfile || !steamInput.trim()}
            className="inline-flex items-center gap-2 bg-[#a855f7] text-white rounded-[9px] px-4 py-2.5 text-sm font-semibold cursor-pointer hover:bg-[#9333ea] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loadingProfile ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
            Buscar perfil
          </button>
        </form>
      )}

      {error && (
        <div className="flex items-start gap-2.5 bg-[#2a1414] border border-[#5c2323] text-[#ff9a9a] rounded-[10px] px-4 py-3 text-sm mb-6">
          <ShieldAlert size={16} className="flex-shrink-0 mt-0.5" />
          {error}
        </div>
      )}

      {steamProfile && (
        <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 flex items-center gap-4 mb-6 flex-wrap">
          {steamProfile.avatarFull && (
            <img
              src={steamProfile.avatarFull}
              alt={steamProfile.personaName}
              className="w-16 h-16 rounded-[10px] border border-[#201f24] flex-shrink-0"
            />
          )}
          <div className="flex-1 min-w-[180px]">
            <div className="text-lg font-bold text-[#f1ecff]">{steamProfile.personaName}</div>
            <a
              href={steamProfile.profileUrl}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-[#9a95a8] hover:text-[#a855f7] transition-colors break-all"
            >
              {steamProfile.profileUrl}
            </a>
          </div>
          <button
            onClick={() => {
              setSteamProfile(null);
              setSelectedBenchmarkId(null);
              setBenchmarkResult(null);
              setSteamInput("");
            }}
            className="text-xs text-[#5c5768] hover:text-[#f1ecff] font-semibold underline decoration-dotted"
          >
            Trocar perfil
          </button>
        </div>
      )}

      {steamProfile && selectedBenchmarkId === null && (
        <KovaaksBenchmarkGrid onSelect={handleSelectBenchmark} />
      )}

      {steamProfile && selectedBenchmarkId !== null && (
        <div>
          <button
            onClick={handleBackToGrid}
            className="inline-flex items-center gap-1.5 text-xs text-[#9a95a8] hover:text-[#f1ecff] font-semibold mb-4 cursor-pointer"
          >
            <ArrowRight size={13} className="rotate-180" /> Voltar para a lista de benchmarks
          </button>

          {loadingBenchmark && (
            <div className="flex items-center gap-2 text-[#9a95a8] text-sm py-10 justify-center">
              <Loader2 size={16} className="animate-spin" /> Carregando resultados de {selectedBenchmarkLabel}…
            </div>
          )}

          {!loadingBenchmark && benchmarkResult && (
            <>
              <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 flex items-center justify-between gap-4 flex-wrap mb-6">
                <div>
                  <div className="text-xs text-[#5c5768] font-semibold mb-0.5">{selectedBenchmarkLabel}</div>
                  <div className="text-[10.5px] text-[#5c5768] font-semibold uppercase tracking-wide">Progresso</div>
                  <div className="text-lg font-extrabold text-[#f1ecff]">
                    {Number(benchmarkResult.benchmark_progress ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10.5px] text-[#5c5768] font-semibold uppercase tracking-wide">Rank Geral</div>
                  <div className="text-lg font-extrabold text-[#f1ecff]">
                    #{benchmarkResult.overall_rank ?? "—"}
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-6">
                {categories.map(([catName, catData]) => (
                  <section key={catName}>
                    <div className="flex items-center justify-between py-3 px-0.5 border-b border-[#201f24] mb-2">
                      <h3 className="text-[15px] font-bold m-0">{catName}</h3>
                      <span className="text-xs text-[#5c5768] font-semibold">
                        Rank #{catData.category_rank ?? "—"}
                      </span>
                    </div>
                    <div className="overflow-x-auto border border-[#201f24] rounded-[10px] bg-[#0c0c0e]">
                      <table className="w-full border-collapse text-sm">
                        <thead>
                          <tr>
                            <th className="text-left py-2.5 px-3.5 text-xs text-[#5c5768] font-semibold border-b border-[#201f24]">Cenário</th>
                            <th className="text-left py-2.5 px-3.5 text-xs text-[#5c5768] font-semibold border-b border-[#201f24]">Score</th>
                            <th className="text-left py-2.5 px-3.5 text-xs text-[#5c5768] font-semibold border-b border-[#201f24]">Rank</th>
                            <th className="text-left py-2.5 px-3.5 text-xs text-[#5c5768] font-semibold border-b border-[#201f24]">KovaaK's Rank</th>
                          </tr>
                        </thead>
                        <tbody>
                          {Object.entries(catData.scenarios || {}).map(([scName, sc]) => (
                            <tr key={scName} className="border-b border-[#201f24] last:border-0">
                              <td className="py-2.5 px-3.5 font-semibold text-[#f1ecff]">{scName}</td>
                              <td className="py-2.5 px-3.5 text-[#c4c8d0]">
                                {Number(sc.score ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}
                              </td>
                              <td className="py-2.5 px-3.5 text-[#9a95a8]">
                                #{sc.scenario_rank ?? sc.leaderboard_rank ?? "—"}
                              </td>
                              <td className="py-2.5 px-3.5">
                                <KovaaksRankBar score={sc.score} rankMaxes={sc.rank_maxes} apiRanks={benchmarkResult.ranks} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                ))}
              </div>
            </>
          )}

          {!loadingBenchmark && !benchmarkResult && !error && (
            <div className="text-center text-[#5c5768] py-10 text-sm border border-[#201f24] rounded-[10px] bg-[#0c0c0e]">
              Esse jogador ainda não tem resultados registrados para {selectedBenchmarkLabel}.
            </div>
          )}
        </div>
      )}

      <p className="text-[#5c5768] text-xs mt-8">
        Dados obtidos em tempo real da API pública do KovaaK's a partir do seu SteamID64. Os ranks
        exibidos (Bronze/Silver/Gold/Platinum/Diamond/Master/Grandmaster) são o sistema padrão do
        KovaaK's — nomes de tier customizados de coleções de terceiros não são expostos por essa API.
      </p>
    </div>
  );
}

export default function AimTrainingPlaylists() {
  const [authenticated, setAuthenticated] = useState(false);
  const [entered, setEntered] = useState(false);
  const [page, setPage] = useState("playlists"); // playlists | sensitivity | resources | accel | rotina | aimlab | tracking | sensimatcher | kovaaks
  const [search, setSearch] = useState("");
  const [activeCat, setActiveCat] = useState("all");
  const [view, setView] = useState("table");
  const [expanded, setExpanded] = useState({});
  const [lightbox, setLightbox] = useState(null);

  function openLightbox(src, alt) {
    setLightbox({ src, alt });
  }

  const totalCount = useMemo(
    () => CATEGORIES.reduce((sum, c) => sum + c.rows.length, 0),
    []
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CATEGORIES.map((cat) => {
      const rows = cat.rows.filter((row) => {
        const inCat = activeCat === "all" || activeCat === cat.cat;
        if (!inCat) return false;
        if (!q) return true;
        const haystack = (row.name + " " + row.desc + " " + row.reason).toLowerCase();
        return haystack.includes(q);
      });
      return { ...cat, rows };
    }).filter((cat) => cat.rows.length > 0);
  }, [search, activeCat]);

  function toggleRow(key) {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  if (!authenticated) {
    return <LoginScreen onSuccess={() => { setAuthenticated(true); setTimeout(() => setEntered(true), 30); }} />;
  }

  return (
    <LightboxContext.Provider value={openLightbox}>
    <div
      className="relative min-h-screen text-[#f1ecff] font-sans transition-opacity duration-500"
      style={{
        background: "#000000",
        backgroundImage:
          "radial-gradient(ellipse 900px 500px at 15% -10%, rgba(168,85,247,0.14), transparent), radial-gradient(ellipse 700px 400px at 85% 0%, rgba(124,58,237,0.10), transparent)",
        opacity: entered ? 1 : 0,
        transform: entered ? "translateY(0)" : "translateY(8px)",
      }}
    >
      <div className="fixed inset-0 z-0">
        <ParticleField />
      </div>
      <header className="sticky top-0 z-40 bg-[#000000]/85 backdrop-blur-md border-b border-[#201f24]">
        <div className="max-w-[1320px] mx-auto px-7 pt-5 pb-4">
          <div className="flex items-baseline justify-between gap-5 flex-wrap">
            <div className="flex items-center gap-3">
              <div
                className="rounded-[9px] overflow-hidden flex items-center justify-center flex-shrink-0"
                style={{ background: "linear-gradient(145deg, #a855f7, #c084fc)", width: 34, height: 34 }}
              >
                <img src={LOGO_URL} alt="aimtraining" className="w-full h-full object-cover" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight m-0">Aim Training — Todas Rotinas</h1>
              </div>
            </div>
            <div className="flex gap-5 items-center text-[#9a95a8] text-[13px] whitespace-nowrap">
              <span><b className="text-[#f1ecff] text-[15px] font-bold">{totalCount}</b> playlists</span>
              <span><b className="text-[#f1ecff] text-[15px] font-bold">{CATEGORIES.length}</b> categorias</span>
            </div>
          </div>

          <div className="mt-4 flex gap-2">
            <button
              onClick={() => setPage("playlists")}
              className={
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors " +
                (page === "playlists"
                  ? "border-[#a855f7] text-[#f1ecff] bg-[#a855f7]/[0.15]"
                  : "border-[#201f24] text-[#9a95a8] bg-[#0c0c0e] hover:text-[#f1ecff]")
              }
            >
              Playlists
            </button>
            <button
              onClick={() => setPage("sensitivity")}
              className={
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors " +
                (page === "sensitivity"
                  ? "border-[#a855f7] text-[#f1ecff] bg-[#a855f7]/[0.15]"
                  : "border-[#201f24] text-[#9a95a8] bg-[#0c0c0e] hover:text-[#f1ecff]")
              }
            >
              Conversor de Sensibilidade
            </button>
            <button
              onClick={() => setPage("resources")}
              className={
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors " +
                (page === "resources"
                  ? "border-[#a855f7] text-[#f1ecff] bg-[#a855f7]/[0.15]"
                  : "border-[#201f24] text-[#9a95a8] bg-[#0c0c0e] hover:text-[#f1ecff]")
              }
            >
              Temas & Recursos
            </button>
            <button
              onClick={() => setPage("accel")}
              className={
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors " +
                (page === "accel"
                  ? "border-[#a855f7] text-[#f1ecff] bg-[#a855f7]/[0.15]"
                  : "border-[#201f24] text-[#9a95a8] bg-[#0c0c0e] hover:text-[#f1ecff]")
              }
            >
              RawAccel & InterAccel
            </button>
            <button
              onClick={() => setPage("rotina")}
              className={
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors " +
                (page === "rotina"
                  ? "border-[#a855f7] text-[#f1ecff] bg-[#a855f7]/[0.15]"
                  : "border-[#201f24] text-[#9a95a8] bg-[#0c0c0e] hover:text-[#f1ecff]")
              }
            >
              Rotina
            </button>
            <button
              onClick={() => setPage("aimlab")}
              className={
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors " +
                (page === "aimlab"
                  ? "border-[#a855f7] text-[#f1ecff] bg-[#a855f7]/[0.15]"
                  : "border-[#201f24] text-[#9a95a8] bg-[#0c0c0e] hover:text-[#f1ecff]")
              }
            >
              Aimlab
            </button>
            <button
              onClick={() => setPage("tracking")}
              className={
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors " +
                (page === "tracking"
                  ? "border-[#a855f7] text-[#f1ecff] bg-[#a855f7]/[0.15]"
                  : "border-[#201f24] text-[#9a95a8] bg-[#0c0c0e] hover:text-[#f1ecff]")
              }
            >
              Tracking
            </button>
            <button
              onClick={() => setPage("sensimatcher")}
              className={
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors " +
                (page === "sensimatcher"
                  ? "border-[#a855f7] text-[#f1ecff] bg-[#a855f7]/[0.15]"
                  : "border-[#201f24] text-[#9a95a8] bg-[#0c0c0e] hover:text-[#f1ecff]")
              }
            >
              Sensitivity Matcher
            </button>
            <button
              onClick={() => setPage("kovaaks")}
              className={
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors " +
                (page === "kovaaks"
                  ? "border-[#a855f7] text-[#f1ecff] bg-[#a855f7]/[0.15]"
                  : "border-[#201f24] text-[#9a95a8] bg-[#0c0c0e] hover:text-[#f1ecff]")
              }
            >
              Consultar Perfil
            </button>
          </div>

          {page === "playlists" && (
          <>
          <div className="mt-7 flex gap-2.5 flex-wrap items-center">
            <div className="relative flex-1 min-w-[280px]">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5c5768] pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nome, descrição ou motivo…"
                className="w-full bg-[#0c0c0e] border border-[#201f24] text-[#f1ecff] rounded-[9px] py-2.5 pl-9 pr-9 text-sm outline-none focus:border-[#a855f7] focus:bg-[#131315] transition-colors"
              />
              {search && (
                <button
                  onClick={() => setSearch("")}
                  aria-label="Limpar busca"
                  className="absolute right-2 top-1/2 -translate-y-1/2 bg-transparent border-none text-[#5c5768] cursor-pointer p-1.5 rounded-md hover:text-[#f1ecff] hover:bg-white/[0.06]"
                >
                  <X size={14} />
                </button>
              )}
            </div>
            <div className="flex gap-0.5 bg-[#0c0c0e] border border-[#201f24] rounded-[9px] p-0.5">
              {["table", "cards"].map((v) => (
                <button
                  key={v}
                  onClick={() => setView(v)}
                  className={
                    "border-none px-3.5 py-1.5 rounded-md text-[13px] font-semibold cursor-pointer transition-colors " +
                    (view === v ? "bg-[#201f24] text-[#f1ecff]" : "bg-transparent text-[#9a95a8]")
                  }
                >
                  {v === "table" ? "Tabela" : "Cartões"}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 flex gap-2 flex-wrap">
            <button
              onClick={() => setActiveCat("all")}
              style={{ "--accent": "#f1ecff" }}
              className={
                "inline-flex items-center gap-1.5 border rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors " +
                (activeCat === "all"
                  ? "border-[#f1ecff] text-[#f1ecff] bg-white/[0.08]"
                  : "border-[#201f24] text-[#9a95a8] bg-[#0c0c0e]")
              }
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#f1ecff] flex-shrink-0" />
              Todas <span className="text-[11.5px] font-bold opacity-70">{totalCount}</span>
            </button>
            {CATEGORIES.map((cat) => (
              <button
                key={cat.cat}
                onClick={() => setActiveCat(cat.cat)}
                className="inline-flex items-center gap-1.5 border rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors"
                style={{
                  borderColor: activeCat === cat.cat ? cat.accent : "#201f24",
                  color: activeCat === cat.cat ? "#f1ecff" : "#9a95a8",
                  background: activeCat === cat.cat ? cat.accent + "29" : "#0c0c0e",
                }}
              >
                <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: cat.accent }} />
                {cat.cat} <span className="text-[11.5px] font-bold opacity-70">{cat.rows.length}</span>
              </button>
            ))}
          </div>
          </>
          )}
        </div>
      </header>

      <main className="relative z-10 max-w-[1320px] mx-auto p-7">
        {page === "sensitivity" && <SensitivityConverter />}
        {page === "resources" && <ThemesResources />}
        {page === "accel" && <AccelTools />}
        {page === "rotina" && <RotinaDiaria />}
        {page === "aimlab" && <AimlabMaps />}
        {page === "tracking" && <Tracking />}
        {page === "sensimatcher" && <SensitivityMatcher />}
        {page === "kovaaks" && <KovaaksProfileLookup />}

        {page === "playlists" && (
        <>
        {filtered.length === 0 && (
          <div className="text-center text-[#5c5768] py-16 text-sm">
            Nenhuma playlist encontrada para essa busca.
          </div>
        )}

        {filtered.map((cat) => (
          <section key={cat.cat} className="mb-10">
            <div className="flex flex-col gap-1 py-3.5 px-0.5 border-b border-[#201f24]">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-2.5 h-2.5 rounded-[3px] flex-shrink-0"
                  style={{ background: cat.accent, boxShadow: `0 0 14px ${cat.accent}99` }}
                />
                <h2 className="text-[17px] m-0 font-bold tracking-tight">{cat.cat}</h2>
                <span className="text-xs text-[#5c5768] bg-[#0c0c0e] border border-[#201f24] px-2 py-0.5 rounded-full font-bold">
                  {cat.rows.length}
                </span>
              </div>
              {cat.desc && <p className="text-[#5c5768] text-[13px] m-0 pl-5">{cat.desc}</p>}
            </div>

            {view === "table" ? (
              <div className="overflow-x-auto border border-t-0 border-[#201f24] rounded-b-[10px] bg-[#0c0c0e]">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr>
                      <th className="text-left py-2.5 px-3.5 text-xs text-[#5c5768] font-semibold border-b border-[#201f24]">Playlist</th>
                      <th className="text-left py-2.5 px-3.5 text-xs text-[#5c5768] font-semibold border-b border-[#201f24]">Código</th>
                      <th className="text-left py-2.5 px-3.5 text-xs text-[#5c5768] font-semibold border-b border-[#201f24] hidden md:table-cell">Descrição</th>
                      <th className="text-left py-2.5 px-3.5 text-xs text-[#5c5768] font-semibold border-b border-[#201f24] hidden md:table-cell">Motivo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cat.rows.map((row, i) => {
                      const key = cat.cat + "-" + row.code + "-" + i;
                      return (
                        <PlaylistRow
                          key={key}
                          row={row}
                          expanded={Boolean(expanded[key])}
                          onToggle={() => toggleRow(key)}
                        />
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {cat.rows.map((row, i) => (
                  <div
                    key={cat.cat + "-" + row.code + "-" + i}
                    className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-4 flex flex-col gap-2"
                  >
                    <div className="font-bold text-[14px]">{row.name}</div>
                    <div className="flex items-center gap-1.5">
                      <code className="text-xs text-[#9a95a8] bg-[#000000] border border-[#201f24] rounded-md px-2 py-1 truncate">
                        {row.code}
                      </code>
                      <CopyButton code={row.code} />
                    </div>
                    {row.desc && <div className="text-[13px] text-[#c4c8d0]">{row.desc}</div>}
                    {row.reason && <div className="text-xs text-[#5c5768]">{row.reason}</div>}
                  </div>
                ))}
              </div>
            )}
          </section>
        ))}
        </>
        )}
      </main>

      <footer className="relative z-10 max-w-[1320px] mx-auto px-7 pb-10 text-xs text-[#5c5768] text-center">
        Organizado a partir da planilha "Aim Training — Todas Rotinas". Clique em um código para copiar.
      </footer>

      <Lightbox src={lightbox?.src} alt={lightbox?.alt} onClose={() => setLightbox(null)} />
    </div>
    </LightboxContext.Provider>
  );
}