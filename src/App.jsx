import { useState, useMemo, useEffect, useRef, createContext, useContext } from "react";
import { Search, X, ChevronRight, Copy, Check, User, Lock, MessageCircle, ArrowRight, ZoomIn, KeyRound, Loader2, ShieldAlert, Users, Video, UploadCloud, Clock, AlertTriangle, RefreshCw, LogOut } from "lucide-react";
import {
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
  PieChart, Pie, Cell,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { supabase } from "./lib/supabaseClient";
import { collectDeviceSignals } from "./lib/fingerprint";

const LOGO_URL = "https://i.pinimg.com/736x/0c/e2/fe/0ce2fe87d48974a5310c09bca66acadf.jpg";

// ============================================================================
// ContentContext — conteúdo pago (rotinas, categorias, benchmarks) NÃO fica
// mais dentro do bundle JS público. Ele é buscado na Edge Function
// get-protected-content, que só devolve algo depois de validar a sessão
// (token + HWID) direto no Postgres. Sem sessão válida, o JSON nem sai do
// servidor — diferente do modelo antigo (if (!authenticated) escondendo
// dado que já tinha sido baixado por qualquer visitante).
// ============================================================================
const ContentContext = createContext({
  content: null,
  loading: true,
  error: null,
});

function useProtectedContent() {
  return useContext(ContentContext);
}

async function fetchProtectedContent(sessionToken) {
  const functionsUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/get-protected-content`;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  const res = await fetch(functionsUrl, {
    method: "GET",
    headers: {
      "x-session-token": sessionToken,
      // O gateway do Supabase exige apikey/Authorization em toda chamada
      // a Edge Function, mesmo que a função em si valide sessão por conta
      // própria. Sem isso, a requisição nem chega no seu index.ts — é
      // rejeitada antes, com "No API key found in request".
      "apikey": anonKey,
      "Authorization": `Bearer ${anonKey}`,
    },
  });
  if (!res.ok) {
    throw new Error(`protected_content_fetch_failed_${res.status}`);
  }
  const json = await res.json();
  return json.content;
}

function ContentProvider({ sessionToken, children }) {
  const [state, setState] = useState({ content: null, loading: true, error: null });

  useEffect(() => {
    let cancelled = false;
    if (!sessionToken) {
      setState({ content: null, loading: false, error: null });
      return;
    }
    setState((s) => ({ ...s, loading: true, error: null }));
    fetchProtectedContent(sessionToken)
      .then((content) => {
        if (!cancelled) setState({ content, loading: false, error: null });
      })
      .catch((err) => {
        if (!cancelled) setState({ content: null, loading: false, error: err.message });
      });
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  return <ContentContext.Provider value={state}>{children}</ContentContext.Provider>;
}

// ============================================================================
// useDragScroll — permite arrastar (clicar e segurar) uma faixa horizontal
// pra rolar, sem depender de barra de scroll visível. Usado nas abas de
// navegação e nos filtros de categoria.
// ============================================================================
function useDragScroll() {
  const ref = useRef(null);
  const state = useRef({ isDown: false, startX: 0, scrollLeft: 0, moved: false });

  function onPointerDown(e) {
    const el = ref.current;
    if (!el) return;
    state.current.isDown = true;
    state.current.moved = false;
    state.current.startX = e.clientX;
    state.current.scrollLeft = el.scrollLeft;
    el.classList.add("cursor-grabbing");
  }

  function onPointerMove(e) {
    const el = ref.current;
    if (!el || !state.current.isDown) return;
    const dx = e.clientX - state.current.startX;
    if (Math.abs(dx) > 3) state.current.moved = true;
    el.scrollLeft = state.current.scrollLeft - dx;
  }

  function endDrag() {
    const el = ref.current;
    state.current.isDown = false;
    if (el) el.classList.remove("cursor-grabbing");
  }

  // Evita que o clique de arraste dispare o onClick do botão logo abaixo do dedo/mouse.
  function onClickCapture(e) {
    if (state.current.moved) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  return {
    ref,
    onMouseDown: onPointerDown,
    onMouseMove: onPointerMove,
    onMouseUp: endDrag,
    onMouseLeave: endDrag,
    onClickCapture,
  };
}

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

/* CATEGORIES removido — agora vem de protectedContent (ver ContentContext) */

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

// ============================================================================
// Sessão: o localStorage guarda só o TOKEN opaco emitido pelo servidor no
// login (não mais HWID+timestamp). O token sozinho não prova nada — ele é
// SEMPRE reconfirmado com validate_session() no Postgres a cada carregamento
// de página (ver revalidateSession, chamado no mount de AimTrainingPlaylists).
// Isso fecha o bypass antigo: antes bastava escrever no localStorage um
// objeto { deviceId, loggedInAt } com o HWID atual pra "logar" sem key nem
// senha, porque a checagem nunca saía do navegador. Agora, sem uma linha
// válida (não expirada, não revogada, HWID batendo) na tabela sessions do
// banco, validate_session sempre retorna ok:false e o acesso é negado.
// ============================================================================
const SESSION_STORAGE_KEY = "__atk_session_token";

function readStoredSessionToken() {
  try {
    return localStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredSessionToken(token) {
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, token);
  } catch {
    // localStorage pode estar bloqueado (modo privado, etc.)
  }
}

function clearStoredSessionToken() {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // noop
  }
}

// Revalida o token contra o Postgres — nunca confia no que está salvo
// localmente sem essa checagem passar. Só o token importa aqui: o
// dispositivo já foi conferido (fingerprint difuso) no momento do login,
// dentro de login_account/register_account. A revalidação contínua só
// confirma que a sessão continua ativa e que o dispositivo não foi
// bloqueado depois (validate_session já checa "trusted" internamente).
async function revalidateSession(token) {
  if (!token) return false;
  const { data, error } = await supabase.rpc("validate_session", {
    p_token: token,
  });
  if (error) return false;
  const result = Array.isArray(data) ? data[0] : data;
  return Boolean(result?.ok);
}

function LoginScreen({ onSuccess }) {
  const [step, setStep] = useState(AUTH_STEPS.LOGIN);
  // "signals" guarda { fingerprint, fingerprint_keys } — não mais um HWID
  // único. O servidor compara os componentes de forma difusa (ver
  // best_trusted_match no Postgres), o que tolera variações entre
  // navegadores no mesmo PC sem depender de um hash fechado e exato.
  const [signals, setSignals] = useState(null);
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
      const s = await collectDeviceSignals();
      if (cancelled) return;
      setSignals(s);
      const { data, error } = await supabase.rpc("check_hwid_registered", {
        p_fingerprint_keys: s.fingerprint_keys,
      });
      if (cancelled) return;
      if (error) {
        console.error("Falha ao verificar dispositivo:", error);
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
    if (!signals || loading) return;
    setLoading(true);
    setError("");

    const { data, error: rpcError } = await supabase.rpc("login_account", {
      p_username: user.trim(),
      p_password: pass,
      p_fingerprint: signals.fingerprint,
      p_fingerprint_keys: signals.fingerprint_keys,
    });

    setLoading(false);

    const result = Array.isArray(data) ? data[0] : data;

    if (rpcError || !result?.success) {
      const reason = result?.reason;
      if (reason === "acesso_nao_autorizado") {
        setError("Acesso não autorizado: esta conta está vinculada a outro dispositivo. Fale com o suporte para liberar este dispositivo.");
      } else if (reason === "acesso_expirado") {
        setError("Sua key expirou. Fale com o suporte para renovar seu acesso.");
      } else if (reason === "limite_de_dispositivos_atingido") {
        setError("Limite de dispositivos atingido para esta conta.");
      } else {
        setError("Usuário ou senha incorretos.");
      }
      setPass("");
      triggerShake();
      return;
    }

    onSuccess(result.session_token);
  }

  async function handleValidateKey(e) {
    e.preventDefault();
    if (!signals || keyLoading) return;
    setKeyLoading(true);
    setKeyError("");

    const { data, error: rpcError } = await supabase.rpc("validate_key", {
      p_key: keyInput.trim(),
      p_fingerprint_keys: signals.fingerprint_keys,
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
    if (!signals || registerLoading) return;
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
      p_fingerprint: signals.fingerprint,
      p_fingerprint_keys: signals.fingerprint_keys,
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

    // Sucesso: registro já cria uma sessão válida (login automático), então
    // vamos direto pro app em vez de pedir login de novo.
    onSuccess(result.session_token);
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
                disabled={loading || !signals}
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
              disabled={keyLoading || !signals}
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
              disabled={registerLoading || !signals}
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

/* ROTINA_ITEMS removido — agora vem de protectedContent (ver ContentContext) */

const ROTINA_STORAGE_KEY = "__atk_rotina_step";

function RotinaDiaria() {
  const { content, loading, error } = useProtectedContent();
  const ROTINA_ITEMS = content?.rotina_items || [];

  const [step, setStep] = useState(1);

  // Só restaura o passo salvo (e valida contra o tamanho real da rotina)
  // depois que ROTINA_ITEMS chega do servidor.
  useEffect(() => {
    if (!ROTINA_ITEMS.length) return;
    try {
      const saved = Number(localStorage.getItem(ROTINA_STORAGE_KEY));
      if (Number.isFinite(saved) && saved >= 1 && saved <= ROTINA_ITEMS.length + 1) {
        setStep(saved);
      }
    } catch {
      // localStorage pode estar bloqueado
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ROTINA_ITEMS.length]);

  useEffect(() => {
    try {
      localStorage.setItem(ROTINA_STORAGE_KEY, String(step));
    } catch {
      // ignora se não conseguir persistir
    }
  }, [step]);

  function goTo(n) {
    setStep(Math.min(Math.max(n, 1), ROTINA_ITEMS.length + 1));
  }

  const total = ROTINA_ITEMS.length;
  const finished = step > total;

  if (loading) {
    return <div className="text-[#5c5768] text-sm p-5">Carregando rotina...</div>;
  }
  if (error || !total) {
    return (
      <div className="text-[#5c5768] text-sm p-5">
        Não foi possível carregar a rotina agora. Tente recarregar a página.
      </div>
    );
  }

  return (
    <div>
      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 mb-6">
        <div className="flex items-center justify-between gap-3 flex-wrap mb-1">
          <h2 className="text-[17px] font-bold m-0">Rotina</h2>
          <button
            onClick={() => goTo(1)}
            className="text-xs font-semibold text-[#9a95a8] hover:text-[#f1ecff] bg-transparent border-none cursor-pointer"
          >
            Reiniciar rotina
          </button>
        </div>
        <p className="text-[#5c5768] text-[13px] m-0 mb-3">
          Ordem sugerida de tarefas e desafios pra montar a sua sessão de treino, do aquecimento até o fim do dia.
          Vá completando na ordem — ao marcar um passo como feito (ou abrir o link do teste), a rotina avança
          automaticamente pro próximo exercício.
        </p>
        <div className="h-1.5 rounded-full bg-[#201f24] overflow-hidden">
          <div
            className="h-full rounded-full"
            style={{
              width: `${(Math.min(step - 1, total) / total) * 100}%`,
              background: "linear-gradient(90deg, #7c3aed, #c084fc)",
            }}
          />
        </div>
        <div className="text-[11px] text-[#5c5768] mt-1.5">
          {finished ? "Rotina concluída" : `Passo ${step} de ${total}`}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {ROTINA_ITEMS.map((item) => {
          const isDone = item.n < step;
          const isActive = item.n === step;
          const isLocked = item.n > step;
          return (
            <div
              key={item.n}
              className={
                "bg-[#0c0c0e] border rounded-[10px] p-4 flex gap-3.5 transition-colors " +
                (isActive ? "border-[#a855f7]" : "border-[#201f24]") +
                (isLocked ? " opacity-45" : "")
              }
            >
              <div
                className="flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold"
                style={{
                  background: isDone ? "#22c55e29" : "#a855f729",
                  border: `1px solid ${isDone ? "#22c55e" : "#a855f7"}`,
                  color: "#f1ecff",
                }}
              >
                {isDone ? <Check size={14} /> : item.n}
              </div>
              <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                <h3 className="text-[14px] font-bold m-0 text-[#f1ecff]">{item.name}</h3>
                {(isActive || isDone) && <p className="text-[13px] text-[#c4c8d0] m-0">{item.desc}</p>}
                {isActive && (
                  <div className="flex gap-2 flex-wrap items-center mt-1">
                    {item.link && (
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => goTo(item.n + 1)}
                        className="inline-flex items-center gap-1.5 self-start bg-[#a855f7]/[0.15] border border-[#a855f7] text-[#f1ecff] rounded-md px-3 py-1.5 text-xs font-semibold no-underline hover:bg-[#a855f7]/[0.25] transition-colors"
                      >
                        Abrir teste <ArrowRight size={13} />
                      </a>
                    )}
                    <button
                      onClick={() => goTo(item.n + 1)}
                      className="inline-flex items-center gap-1.5 bg-transparent border border-[#201f24] text-[#9a95a8] rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer hover:text-[#f1ecff] hover:border-[#a855f7] transition-colors"
                    >
                      {item.link ? "Já fiz, avançar" : "Concluir e avançar"} <ChevronRight size={13} />
                    </button>
                    {item.n > 1 && (
                      <button
                        onClick={() => goTo(item.n - 1)}
                        className="bg-transparent border-none text-[#5c5768] text-xs font-semibold cursor-pointer hover:text-[#f1ecff]"
                      >
                        Voltar
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {finished && (
        <div className="text-center text-[#c4c8d0] py-8 text-sm">
          Rotina concluída 🎉 — clique em "Reiniciar rotina" pra começar de novo amanhã.
        </div>
      )}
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
  const [subCat, setSubCat] = useState("ferramentas");

  return (
    <div>
      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 mb-6">
        <h2 className="text-[17px] font-bold m-0 mb-1">RawAccel & InterAccel</h2>
        <p className="text-[#5c5768] text-[13px] m-0">
          Ferramentas de aceleração de mouse pra quem quer ajustar o comportamento da mira fora das opções padrão do jogo.
        </p>
      </div>

      <div className="flex gap-0.5 bg-[#0c0c0e] border border-[#201f24] rounded-[9px] p-0.5 mb-6 w-fit">
        <button
          onClick={() => setSubCat("ferramentas")}
          className={
            "border-none px-4 py-2 rounded-md text-[13px] font-semibold cursor-pointer transition-colors " +
            (subCat === "ferramentas" ? "bg-[#201f24] text-[#f1ecff]" : "bg-transparent text-[#9a95a8]")
          }
        >
          Downloads & Configs
        </button>
        <button
          onClick={() => setSubCat("gerador")}
          className={
            "border-none px-4 py-2 rounded-md text-[13px] font-semibold cursor-pointer transition-colors " +
            (subCat === "gerador" ? "bg-[#201f24] text-[#f1ecff]" : "bg-transparent text-[#9a95a8]")
          }
        >
          Gerador de Config
        </button>
      </div>

      {subCat === "gerador" ? (
        <AccelConfigGenerator />
      ) : (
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
      )}
    </div>
  );
}

// Grupo de opções em formato de "pill buttons", reutilizado pelos geradores
// (RawAccel/InterAccel e Sensibilidade FiveM) pra montar os questionários.
function ChoiceGroup({ label, options, value, onChange, columns }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs text-[#9a95a8] font-semibold">{label}</span>
      <div className={"grid gap-2 " + (columns ? `grid-cols-${columns}` : "flex flex-wrap")}>
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={
              "border rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors " +
              (value === opt.value
                ? "border-[#a855f7] text-[#f1ecff] bg-[#a855f7]/[0.15]"
                : "border-[#201f24] text-[#9a95a8] bg-[#0c0c0e] hover:text-[#f1ecff]")
            }
          >
            {opt.label}
          </button>
        ))}
      </div>
    </label>
  );
}

// Card genérico usado pelos geradores pra mostrar cada parâmetro calculado
// junto de uma explicação curta do que ele faz.
function ConfigParamRow({ label, value, note }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 border-b border-[#201f24] last:border-b-0">
      <div>
        <div className="text-[13px] font-semibold text-[#f1ecff]">{label}</div>
        {note && <div className="text-[11.5px] text-[#5c5768] mt-0.5">{note}</div>}
      </div>
      <div className="text-[13px] font-bold text-[#c084fc] whitespace-nowrap">{value}</div>
    </div>
  );
}

// ----------------------------------------------------------------------------
// Gerador de config — RawAccel
//
// Lógica baseada no guia oficial do RawAccel (github.com/RawAccelOfficial):
// - "Linear" com growth base baixo é o ponto de partida mais seguro pra quem
//   quer manter consistência no tracking (curva previsível, sem "surpresas").
// - "Natural"/"Motivity" (decay rate) dá uma curva que suaviza a transição,
//   bom pra quem quer uma mistura de tracking com flicks (não é tão abrupta
//   quanto o Jump, nem tão "reta" quanto o Linear).
// - "Jump" dá um salto de sensibilidade acima de um certo input speed, ótimo
//   pra quem quer flicks mais rápidos sem alterar a sensação em mira lenta
//   (tracking/micro-ajustes ficam intocados abaixo do threshold).
// - O "cap" (limite) evita que a aceleração continue crescendo pra sempre e
//   quebre o controle em movimentos muito rápidos.
// - O "input offset" atrasa o início da aceleração — quanto maior, mais
//   "zona morta" de precisão você tem em mira lenta antes da curva começar.
// ----------------------------------------------------------------------------
function computeRawAccelConfig({ focus, sensLevel, dpi, polling, aggressiveness, offsetPref }) {
  const aggr = { sutil: 0.6, moderado: 1, agressivo: 1.5 }[aggressiveness] || 1;
  const dpiNum = Number(dpi) || 800;

  let mode = "Linear";
  let growthLabel = "Growth Base (Acceleration)";
  let growth = 0.015 * aggr;
  let capValue = 1.3 + 0.2 * aggr;

  if (focus === "flick") {
    mode = "Jump";
    growth = 0.06 * aggr;
    capValue = 2.0 + 0.6 * aggr;
  } else if (focus === "hibrido") {
    mode = "Natural";
    growthLabel = "Decay Rate (Acceleration)";
    growth = 0.05 * aggr;
    capValue = 1.6 + 0.4 * aggr;
  }

  if (sensLevel === "alta") capValue *= 0.85;
  if (sensLevel === "baixa") capValue *= 1.1;

  const inputOffset = offsetPref === "depois" ? Math.round(6 + 6 * aggr) : 0;

  // Campos presentes na tela principal do RawAccel, fora do menu de curva:
  // Sens Multiplier, Y/X Ratio, Rotation (com "Lock X & Y" travando a razão
  // em 1) e Angle Snapping (dentro do menu "Anisotropy"). Mantemos neutros
  // por padrão — não alteram a curva calculada; o usuário pode destravar e
  // ajustar por conta própria.
  const yxRatio = 1.0;
  const rotation = 0;
  const angleSnapping = 0;
  const lockXY = true;

  // Parâmetros específicos de cada modo de curva. No modo "Jump" o RawAccel
  // não usa Growth/Cap — usa Input (velocidade de entrada, em contagens/ms,
  // onde o salto acontece), Output (multiplicador de sensibilidade nesse
  // ponto) e Smooth (largura da suavização da transição, 0–1).
  let params;
  if (mode === "Jump") {
    const input = Math.round(14 + 8 * aggr);
    const output = Number(capValue.toFixed(2));
    const smooth = Number(Math.min(1, 0.5 + 0.15 * aggr).toFixed(2));
    params = [
      { label: "Input", value: input, note: "Velocidade de entrada (contagens/ms) onde o salto de sensibilidade acontece." },
      { label: "Output", value: output, note: "Multiplicador de sensibilidade aplicado a partir do Input." },
      { label: "Smooth", value: smooth, note: "Suaviza a transição do salto em vez de um degrau abrupto (0 = sem suavização)." },
    ];
  } else {
    params = [
      { label: growthLabel, value: Number(growth.toFixed(3)), note: "Quão rápido a sensibilidade cresce com a velocidade do movimento." },
      { label: "Cap Type / Cap", value: `Output · ${Number(capValue.toFixed(2))}x`, note: "Limita pelo resultado final; é a sensibilidade máxima que a curva pode atingir." },
    ];
  }

  return {
    mode,
    growthLabel,
    growth: Number(growth.toFixed(3)),
    capType: "Output",
    capValue: Number(capValue.toFixed(2)),
    inputOffset,
    sensMultiplier: 1.0,
    yxRatio,
    rotation,
    angleSnapping,
    lockXY,
    gain: focus !== "flick",
    dpi: dpiNum,
    polling,
    params,
  };
}

function RawAccelGenerator() {
  const [focus, setFocus] = useState("tracking");
  const [sensLevel, setSensLevel] = useState("media");
  const [dpi, setDpi] = useState("800");
  const [polling, setPolling] = useState("1000");
  const [aggressiveness, setAggressiveness] = useState("moderado");
  const [offsetPref, setOffsetPref] = useState("logo");

  const cfg = useMemo(
    () => computeRawAccelConfig({ focus, sensLevel, dpi, polling, aggressiveness, offsetPref }),
    [focus, sensLevel, dpi, polling, aggressiveness, offsetPref]
  );

  const summaryText =
    `RawAccel — config gerada\n` +
    `Curve Type: ${cfg.mode}\n` +
    `Sens Multiplier: ${cfg.sensMultiplier}\n` +
    `Y/X Ratio: ${cfg.yxRatio}\n` +
    `Rotation: ${cfg.rotation}\n` +
    `Lock X & Y: ${cfg.lockXY ? "On" : "Off"}\n` +
    `Gain: ${cfg.gain ? "On" : "Off"}\n` +
    cfg.params.map((p) => `${p.label}: ${p.value}`).join("\n") + "\n" +
    `Input Offset: ${cfg.inputOffset}\n` +
    `Angle Snapping: ${cfg.angleSnapping}\n` +
    `DPI: ${cfg.dpi} | Polling: ${cfg.polling}Hz`;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 flex flex-col gap-4">
        <ChoiceGroup
          label="Qual seu foco principal?"
          value={focus}
          onChange={setFocus}
          options={[
            { value: "tracking", label: "Tracking / precisão" },
            { value: "flick", label: "Flicking" },
            { value: "hibrido", label: "Híbrido" },
          ]}
        />
        <ChoiceGroup
          label="Como é sua sensibilidade atual?"
          value={sensLevel}
          onChange={setSensLevel}
          options={[
            { value: "baixa", label: "Baixa" },
            { value: "media", label: "Média" },
            { value: "alta", label: "Alta" },
          ]}
        />
        <ChoiceGroup
          label="Quanto de boost você quer em movimentos rápidos?"
          value={aggressiveness}
          onChange={setAggressiveness}
          options={[
            { value: "sutil", label: "Sutil" },
            { value: "moderado", label: "Moderado" },
            { value: "agressivo", label: "Agressivo" },
          ]}
        />
        <ChoiceGroup
          label="Quando a aceleração deve começar a agir?"
          value={offsetPref}
          onChange={setOffsetPref}
          options={[
            { value: "logo", label: "Logo de cara" },
            { value: "depois", label: "Só depois de um offset (mais precisão no lento)" },
          ]}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs text-[#9a95a8] font-semibold">DPI do mouse</span>
            <input
              type="number"
              value={dpi}
              onChange={(e) => setDpi(e.target.value)}
              className="bg-[#000000] border border-[#201f24] text-[#f1ecff] rounded-[9px] py-2 px-3 text-sm outline-none focus:border-[#a855f7]"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs text-[#9a95a8] font-semibold">Polling rate</span>
            <select
              value={polling}
              onChange={(e) => setPolling(e.target.value)}
              className="bg-[#000000] border border-[#201f24] text-[#f1ecff] rounded-[9px] py-2 px-3 text-sm outline-none focus:border-[#a855f7]"
            >
              {["500", "1000", "2000", "4000", "8000"].map((p) => (
                <option key={p} value={p}>{p} Hz</option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 flex flex-col">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-bold text-[#f1ecff] m-0">Sua config gerada</h3>
          <CopyButton code={summaryText} />
        </div>
        <ConfigParamRow label="Curve Type" value={cfg.mode} note="O tipo de curva de aceleração no RawAccel." />
        <ConfigParamRow label="Sens Multiplier" value={cfg.sensMultiplier} note="Mantém sua sensibilidade base intacta; a curva faz o resto." />
        <ConfigParamRow label="Y/X Ratio" value={cfg.yxRatio} note="Razão entre sensibilidade vertical e horizontal." />
        <ConfigParamRow label="Rotation" value={cfg.rotation} note="Rotaciona o vetor de input do mouse (graus)." />
        <ConfigParamRow label="Lock X & Y" value={cfg.lockXY ? "On" : "Off"} note="Trava o Y/X Ratio em 1 pra manter a mesma curva nos dois eixos." />
        <ConfigParamRow label="Gain" value={cfg.gain ? "On" : "Off"} note="Suaviza a transição pro cap em vez de um corte abrupto." />
        {cfg.params.map((p) => (
          <ConfigParamRow key={p.label} label={p.label} value={p.value} note={p.note} />
        ))}
        <ConfigParamRow label="Input Offset" value={cfg.inputOffset} note="Velocidade mínima de input antes da aceleração começar a agir." />
        <ConfigParamRow label="Angle Snapping" value={cfg.angleSnapping} note="Corrige pequenos desvios de ângulo em linhas retas (dentro do menu Anisotropy). 0 = desligado." />
        <p className="text-[11px] text-[#5c5768] mt-3 leading-relaxed">
          Abra o RawAccel, cole esses valores nos campos correspondentes e teste primeiro no desktop
          (movimentos lentos e flicks) antes de levar pro jogo. Ajuste fino: se sentir "carro andando sozinho"
          no tracking, reduza o {cfg.growthLabel.split(" ")[0]}; se os flicks ainda estiverem curtos, suba o Output/Cap.
        </p>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------
// Gerador de config — InterAccel
//
// InterAccel (driver da Interception, criado pelo KovaaK/povohat) tem só 3
// modos: "Original" (power curve: sens += (rate*accel)^power), "Natural"
// (decaimento exponencial, mais suave) e "Natural Log" (crescimento
// logarítmico, ótimo pra manter precisão em baixa velocidade sem perder
// muito no topo). Importante: por usar o driver Interception, vários
// anticheats (Vanguard, EasyAntiCheat em alguns jogos) bloqueiam ou banem o
// uso dele — hoje a comunidade recomenda RawAccel pra jogos competitivos e
// deixa o InterAccel só pra treino isolado (aim trainers/desktop).
// ----------------------------------------------------------------------------
function computeInterAccelConfig({ focus, aggressiveness, offsetPref }) {
  const aggr = { sutil: 0.6, moderado: 1, agressivo: 1.5 }[aggressiveness] || 1;

  let mode = "Natural Log";
  let accel = 0.15 * aggr;
  let power = null;
  let sensCap = 1.3 + 0.2 * aggr;

  if (focus === "flick") {
    mode = "Original (power)";
    accel = 0.02 * aggr;
    power = 2;
    sensCap = 2.0 + 0.6 * aggr;
  } else if (focus === "hibrido") {
    mode = "Natural (Taunty)";
    accel = 0.08 * aggr;
    sensCap = 1.6 + 0.4 * aggr;
  }

  const offset = offsetPref === "depois" ? Math.round(6 + 6 * aggr) : 0;

  // Campos do InterGUI que ficam fora do menu de curva (visíveis na tela
  // principal, ver imagem do Intercept Mouse Accel Filter Config): Sensitivity
  // (multiplicador base, aplicado ANTES da curva), Speed Cap (teto de
  // velocidade de input, 0 = sem limite), Pre-Scale X/Y (escala aplicada
  // antes da curva, útil pra corrigir mouse pads/monitores não quadrados) e
  // Post-Scale X/Y (escala aplicada depois da curva — o que a config antiga
  // chamava só de "postScale", agora separado por eixo). Angle Snapping e
  // Angle controlam a correção de ângulo em linhas retas.
  return {
    mode,
    sensitivity: 1.0,
    accel: Number(accel.toFixed(3)),
    power,
    sensCap: Number(sensCap.toFixed(2)),
    speedCap: 0,
    offset,
    preScaleX: 1.0,
    preScaleY: 1.0,
    postScaleX: 1.0,
    postScaleY: 1.0,
    angleSnapping: 0,
    angle: 0,
  };
}

function InterAccelGenerator() {
  const [focus, setFocus] = useState("tracking");
  const [aggressiveness, setAggressiveness] = useState("moderado");
  const [offsetPref, setOffsetPref] = useState("logo");

  const cfg = useMemo(
    () => computeInterAccelConfig({ focus, aggressiveness, offsetPref }),
    [focus, aggressiveness, offsetPref]
  );

  const summaryText =
    `InterAccel — config gerada\n` +
    `AccelMode: ${cfg.mode}\n` +
    `Sensitivity: ${cfg.sensitivity}\n` +
    `Acceleration: ${cfg.accel}\n` +
    (cfg.power ? `Power: ${cfg.power}\n` : "") +
    `Sensitivity Cap: ${cfg.sensCap}\n` +
    `Speed Cap: ${cfg.speedCap}\n` +
    `Offset: ${cfg.offset}\n` +
    `Pre-Scale X: ${cfg.preScaleX}\n` +
    `Pre-Scale Y: ${cfg.preScaleY}\n` +
    `Post-Scale X: ${cfg.postScaleX}\n` +
    `Post-Scale Y: ${cfg.postScaleY}\n` +
    `AngleSnapping: ${cfg.angleSnapping}\n` +
    `Angle: ${cfg.angle}`;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 flex flex-col gap-4">
        <div className="flex items-start gap-2.5 bg-[#2a1414] border border-[#5c2323] text-[#ff9a9a] rounded-[10px] px-4 py-3 text-xs">
          <ShieldAlert size={15} className="flex-shrink-0 mt-0.5" />
          O InterAccel usa o driver Interception, que é bloqueado/banido por alguns anticheats
          (ex: Vanguard). Use só em jogos sem anticheat restritivo ou pra treino no desktop —
          pra jogos competitivos com anticheat, prefira o RawAccel.
        </div>
        <ChoiceGroup
          label="Qual seu foco principal?"
          value={focus}
          onChange={setFocus}
          options={[
            { value: "tracking", label: "Tracking / precisão" },
            { value: "flick", label: "Flicking" },
            { value: "hibrido", label: "Híbrido" },
          ]}
        />
        <ChoiceGroup
          label="Quanto de boost você quer em movimentos rápidos?"
          value={aggressiveness}
          onChange={setAggressiveness}
          options={[
            { value: "sutil", label: "Sutil" },
            { value: "moderado", label: "Moderado" },
            { value: "agressivo", label: "Agressivo" },
          ]}
        />
        <ChoiceGroup
          label="Quando a aceleração deve começar a agir?"
          value={offsetPref}
          onChange={setOffsetPref}
          options={[
            { value: "logo", label: "Logo de cara" },
            { value: "depois", label: "Só depois de um offset" },
          ]}
        />
      </div>

      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 flex flex-col">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-bold text-[#f1ecff] m-0">Sua config gerada</h3>
          <CopyButton code={summaryText} />
        </div>
        <ConfigParamRow label="AccelMode" value={cfg.mode} note="Curva de aceleração usada pelo InterAccel." />
        <ConfigParamRow label="Sensitivity" value={cfg.sensitivity} note="Multiplicador de sensibilidade base, aplicado antes da curva." />
        <ConfigParamRow label="Acceleration" value={cfg.accel} note="Controla quão rápido a sensibilidade sobe com a velocidade do mouse." />
        {cfg.power && <ConfigParamRow label="Power" value={cfg.power} note="Expoente da curva no modo Original — quanto maior, mais agressiva." />}
        <ConfigParamRow label="Sensitivity Cap" value={`${cfg.sensCap}x`} note="Limite máximo de multiplicador de sensibilidade." />
        <ConfigParamRow label="Speed Cap" value={cfg.speedCap} note="Teto de velocidade de input considerada pela curva. 0 = sem limite." />
        <ConfigParamRow label="Offset" value={cfg.offset} note="Velocidade mínima antes da curva começar a agir." />
        <ConfigParamRow label="Pre-Scale X" value={cfg.preScaleX} note="Escala aplicada ao eixo X antes da curva de aceleração." />
        <ConfigParamRow label="Pre-Scale Y" value={cfg.preScaleY} note="Escala aplicada ao eixo Y antes da curva de aceleração." />
        <ConfigParamRow label="Post-Scale X" value={cfg.postScaleX} note="Escala aplicada ao eixo X depois da curva de aceleração." />
        <ConfigParamRow label="Post-Scale Y" value={cfg.postScaleY} note="Escala aplicada ao eixo Y depois da curva de aceleração." />
        <ConfigParamRow label="AngleSnapping" value={cfg.angleSnapping} note="Corrige pequenos desvios de ângulo em linhas retas. 0 = desligado." />
        <ConfigParamRow label="Angle" value={cfg.angle} note="Rotação do vetor de input do mouse (graus)." />
        <p className="text-[11px] text-[#5c5768] mt-3 leading-relaxed">
          No InterGUI, abra o menu de configuração manual e insira esses valores. Teste com
          "FancyOutput" no console (veja o README do InterAccel) se quiser ver os números em
          tempo real enquanto mira.
        </p>
      </div>
    </div>
  );
}

function AccelConfigGenerator() {
  const [tab, setTab] = useState("rawaccel");

  return (
    <div>
      <p className="text-[#5c5768] text-[13px] mb-5">
        Responda algumas perguntas sobre seu estilo de jogo e a gente monta uma config inicial de
        aceleração de mouse pra você testar e ajustar. Cada categoria (RawAccel e InterAccel) tem
        sua própria lógica e parâmetros.
      </p>

      <div className="flex gap-0.5 bg-[#0c0c0e] border border-[#201f24] rounded-[9px] p-0.5 mb-5 w-fit">
        <button
          onClick={() => setTab("rawaccel")}
          className={
            "border-none px-4 py-2 rounded-md text-[13px] font-semibold cursor-pointer transition-colors " +
            (tab === "rawaccel" ? "bg-[#201f24] text-[#f1ecff]" : "bg-transparent text-[#9a95a8]")
          }
        >
          RawAccel
        </button>
        <button
          onClick={() => setTab("interaccel")}
          className={
            "border-none px-4 py-2 rounded-md text-[13px] font-semibold cursor-pointer transition-colors " +
            (tab === "interaccel" ? "bg-[#201f24] text-[#f1ecff]" : "bg-transparent text-[#9a95a8]")
          }
        >
          InterAccel
        </button>
      </div>

      {tab === "rawaccel" ? <RawAccelGenerator /> : <InterAccelGenerator />}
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
        {sensiValid && !Number.isInteger(sensiNum) && (
          <p className="text-[#9a95a8] text-xs mt-3 mb-0">
            Dica: no jogo, a sensibilidade do FiveM (profile_mouseOnFootScale) só aceita números
            inteiros — se {sensiNum} não for um valor que você já usa de outro lugar, arredonde.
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

// ----------------------------------------------------------------------------
// Gerador de Sensibilidade — FiveM
//
// Diferente do conversor acima (que traduz uma sensi que você já usa no
// FiveM pra uma distância 360° equivalente), esse gerador parte do zero: faz
// perguntas sobre o seu estilo de jogo e sugere uma sensibilidade do FiveM
// pra você testar, usando a mesma tabela real de DPI → distância 360° e o
// fator de sensibilidade do FiveM (MULTIPLICATION_FACTORS/interpolateFactor)
// já usados no conversor — só que de trás pra frente: a partir de uma
// distância 360° alvo (cm), procura a sensibilidade do FiveM mais próxima
// que produz essa distância no seu DPI.
//
// As distâncias-alvo seguem o consenso comum de aim training: sensibilidades
// mais baixas (maior cm/360, mais movimento físico) favorecem tracking e
// controle fino; sensibilidades mais altas (menor cm/360) favorecem flicks
// e giros rápidos. "Híbrido" fica no meio do caminho.
// ----------------------------------------------------------------------------
const FIVEM_TARGET_CM = {
  tracking: { baixa: 52, media: 38, alta: 28 },
  flick: { baixa: 42, media: 30, alta: 20 },
  hibrido: { baixa: 47, media: 34, alta: 24 },
};

// FiveM (via profile_mouseOnFootScale, digitado no console F8) só aceita
// valores INTEIROS de sensibilidade — não existe "4.5" dentro do jogo. Por
// isso a busca varre apenas números inteiros entre o mínimo e o máximo.
function findFivemSensiForDistance(dpi, targetCm) {
  let best = null;
  let bestDiff = Infinity;
  for (let s = FIVEM_SENSI_MIN; s <= FIVEM_SENSI_MAX; s += 1) {
    const dist = calcularDistanceFiveM(dpi, s);
    if (dist === null) continue;
    const diff = Math.abs(dist - targetCm);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = s;
    }
  }
  return best;
}

function FiveMSensitivityGenerator() {
  const [dpi, setDpi] = useState("800");
  const [focus, setFocus] = useState("tracking");
  const [sensLevel, setSensLevel] = useState("media");

  const dpiNum = Number(dpi);

  const result = useMemo(() => {
    if (!DPI_DISTANCE_TABLE[dpiNum]) return null;
    const targetCm = FIVEM_TARGET_CM[focus][sensLevel];
    const sensi = findFivemSensiForDistance(dpiNum, targetCm);
    if (sensi === null) return null;
    const actualCm = calcularDistanceFiveM(dpiNum, sensi);
    // Se o melhor resultado encostou no limite (-50 ou 50) e ainda assim
    // ficou longe do alvo, esse DPI não consegue chegar na sensação
    // desejada só com a sensibilidade do FiveM — sugerir "50" (ou "-50")
    // nesse caso é enganoso, então sinalizamos e recomendamos trocar o DPI.
    const atBoundary = sensi === FIVEM_SENSI_MIN || sensi === FIVEM_SENSI_MAX;
    const relError = Math.abs(actualCm - targetCm) / targetCm;
    const unreachable = atBoundary && relError > 0.12;
    return { targetCm, sensi, actualCm, unreachable };
  }, [dpiNum, focus, sensLevel]);

  return (
    <div>
      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 mb-6">
        <h2 className="text-[17px] font-bold m-0 mb-1">Gerador de Sensibilidade — FiveM</h2>
        <p className="text-[#5c5768] text-[13px] m-0">
          Responda o que você busca no jogo e a gente sugere uma sensibilidade do FiveM pra testar,
          baseada na mesma tabela real de distância 360° usada no conversor.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 flex flex-col gap-4">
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
          <ChoiceGroup
            label="Qual seu foco principal?"
            value={focus}
            onChange={setFocus}
            options={[
              { value: "tracking", label: "Tracking" },
              { value: "flick", label: "Flick" },
              { value: "hibrido", label: "Híbrido" },
            ]}
          />
          <ChoiceGroup
            label="Prefere sensibilidade mais baixa ou mais alta?"
            value={sensLevel}
            onChange={setSensLevel}
            options={[
              { value: "baixa", label: "Baixa (mais mira física)" },
              { value: "media", label: "Média" },
              { value: "alta", label: "Alta (mais rápida)" },
            ]}
          />
        </div>

        <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 flex flex-col items-center justify-center text-center gap-2">
          <div className="text-xs text-[#9a95a8] font-semibold">Sensibilidade sugerida (FiveM)</div>
          <div className="text-[32px] font-extrabold text-[#f1ecff]">
            {result ? result.sensi : "—"}
          </div>
          {result && (
            <>
              <div className="text-xs text-[#5c5768]">
                ≈ {result.actualCm} cm/360° (alvo: {result.targetCm} cm)
              </div>
              <div className="bg-[#000000] border border-[#201f24] rounded-md px-3 py-1.5 text-xs font-mono text-[#c084fc]">
                profile_mouseOnFootScale {result.sensi}
              </div>
              <CopyButton code={`profile_mouseOnFootScale ${result.sensi}`} />
            </>
          )}
          {result && result.unreachable && (
            <div className="flex items-start gap-2 bg-[#2a1414] border border-[#5c2323] text-[#ff9a9a] rounded-[10px] px-3 py-2.5 text-xs mt-1 text-left">
              <ShieldAlert size={14} className="flex-shrink-0 mt-0.5" />
              Nesse DPI, a sensibilidade do FiveM já bateu no limite ({result.sensi}) e ainda assim
              não chega perto da sensação que você pediu. Sensibilidade do FiveM só aceita números
              inteiros de {FIVEM_SENSI_MIN} a {FIVEM_SENSI_MAX} — pra alcançar o alvo real, ajuste o
              DPI do seu mouse (menor DPI = precisa de sensi mais alta; maior DPI = sensi mais baixa)
              e gere de novo.
            </div>
          )}
          <p className="text-[11px] text-[#5c5768] mt-2 leading-relaxed">
            Comece com esse valor e ajuste pra cima ou pra baixo aos poucos — o número é um ponto
            de partida calculado, não uma regra fixa. Sensibilidade do FiveM só aceita valores
            inteiros (sem casas decimais). O que importa é conseguir alcançar todos os cantos da
            tela sem levantar o mouse e ainda manter controle nos ajustes finos.
          </p>
        </div>
      </div>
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

// Lista fixa de benchmarks pré-definidos, organizada por categoria (a mesma
// organização usada na planilha de referência). Cada categoria tem seus
// benchmarks com { id, label }; o id é o benchmarkId real usado pela API do
// KovaaK's para buscar o progresso do jogador.
const KOVAAKS_BENCHMARKS_BY_CATEGORY = [
  {
    category: "Tracking",
    benchmarks: [
      { id: 595, label: "Aimerz+ Precise Tracking" },
      { id: 730, label: "Aimerz+ Reactive Tracking" },
      { id: 2531, label: "cA Ground Tracking S1" },
      { id: 977, label: "Ground Track DOJO 道場" },
      { id: 880, label: "Pasu Track DOJO 道場" },
    ],
  },
  {
    category: "Static",
    benchmarks: [
      { id: 819, label: "Aimerz+ Static Clicking" },
      { id: 535, label: "cA Static S1" },
    ],
  },
  {
    category: "Clicking",
    benchmarks: [
      { id: 918, label: "Stellar - Speed Clicking Benchmarks" },
      { id: 582, label: "Aimerz+ Dynamic Clicking" },
      { id: 819, label: "Aimerz+ Static Clicking" },
    ],
  },
  {
    category: "Precise",
    benchmarks: [
      { id: 593, label: "Aimerz+ Precise Tracking" },
    ],
  },
  {
    category: "Smooth",
    benchmarks: [
      { id: 1908, label: "xyz Smoothness" },
      { id: 2450, label: "xyz Smoothness V2" },
    ],
  },
  {
    category: "Ground",
    benchmarks: [
      { id: 2531, label: "cA Ground Tracking S1" },
      { id: 977, label: "Ground Track DOJO 道場" },
      { id: 962, label: "Jade Palace Ground" },
    ],
  },
  {
    category: "Micro",
    benchmarks: [
      { id: 550, label: "Anima Micro v1" },
      { id: 615, label: "Anima Micro v2" },
    ],
  },
  {
    category: "Reactive",
    benchmarks: [
      { id: 730, label: "Aimerz+ Reactive Tracking" },
    ],
  },
  {
    category: "Dynamic",
    benchmarks: [
      { id: 582, label: "Aimerz+ Dynamic Clicking" },
    ],
  },
  {
    category: "Evasive",
    benchmarks: [
      { id: 596, label: "Aimerz+ Evasive Switching" },
    ],
  },
  {
    category: "Switching",
    benchmarks: [
      { id: 596, label: "Aimerz+ Evasive Switching" },
    ],
  },
];

// Ranks padrão do KovaaK's (No Rank + 19 tiers), na ordem que a própria API
// devolve no campo "ranks" da resposta de progresso de benchmark.
// Dados de referência genéricos (nomes de rank padrão do KovaaK's), não são
// conteúdo pago — ficam locais mesmo.
const KOVAAKS_DEFAULT_RANK_NAMES = [
  "No Rank", "Bronze I", "Bronze II", "Bronze III",
  "Silver I", "Silver II", "Silver III",
  "Gold I", "Gold II", "Gold III",
  "Plat I", "Plat II", "Plat III",
  "Diamond I", "Diamond II", "Diamond III",
  "Master I", "Master II", "Master III",
  "Grandmaster",
];

// Alguns cenários (tipicamente os que medem "Precisão"/tracking em certos
// benchmarks) devolvem o campo "score" inflado em exatamente x100 pela API
// do KovaaK's (ex: 169200 em vez de 1692), enquanto o "rank_maxes" desse
// mesmo cenário vem correto. Detectamos isso comparando a magnitude do score
// com o maior threshold: se o score for muito maior que o topo dos ranks
// (coisa que só acontece quando ele veio inflado — ninguém passa 15x+ o
// corte máximo), dividimos por 100 antes de usar em qualquer lugar.
function normalizeScenarioScore(rawScore, rankMaxes) {
  const s = Number(rawScore) || 0;
  const maxThreshold = Array.isArray(rankMaxes) && rankMaxes.length
    ? rankMaxes[rankMaxes.length - 1]
    : null;
  if (maxThreshold && maxThreshold > 0 && s > maxThreshold * 15) {
    return s / 100;
  }
  return s;
}

function getScenarioRankInfo(score, rankMaxes, apiRanks) {
  const s = normalizeScenarioScore(score, rankMaxes);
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
    displayScore: s,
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

// Extrai a lista de nomes/cores de tier (sem o "No Rank" inicial) a partir do
// que a API devolve pro benchmark, com fallback pro sistema padrão de ranks.
function getTierList(apiRanks) {
  if (Array.isArray(apiRanks) && apiRanks.length > 1) {
    return apiRanks.slice(1).map((r, i) => ({
      name: r?.name || `Tier ${i + 1}`,
      color: r?.color && r.color.trim() ? r.color : "#a855f7",
    }));
  }
  return KOVAAKS_DEFAULT_RANK_NAMES.slice(1).map((n) => ({ name: n, color: "#a855f7" }));
}

// Tabela de cenários com uma coluna por tier de rank (Bronze/Silver/Gold/...),
// com uma barrinha de progresso desenhada dentro da coluna correspondente ao
// tier atual do jogador — no estilo da tabela "SCENARIO / SCORE / BRONZE /
// SILVER / GOLD / ..." do KovaaK's Benchmark Tracker.
function KovaaksScenarioTable({ scenarios, apiRanks }) {
  const entries = Object.entries(scenarios || {});
  if (entries.length === 0) return null;

  const maxCols = entries.reduce((m, [, sc]) => Math.max(m, (sc.rank_maxes || []).length), 0);
  const tierList = getTierList(apiRanks).slice(0, maxCols);

  return (
    <div className="overflow-x-auto border border-[#201f24] rounded-[10px] bg-[#0c0c0e]">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            <th className="text-left py-2.5 px-3.5 text-[11px] text-[#5c5768] font-bold uppercase tracking-wide border-b border-[#201f24]">Scenario</th>
            <th className="text-left py-2.5 px-3.5 text-[11px] text-[#5c5768] font-bold uppercase tracking-wide border-b border-[#201f24]">Score</th>
            {tierList.map((t) => (
              <th
                key={t.name}
                className="text-left py-2.5 px-3.5 text-[11px] font-bold uppercase tracking-wide border-b border-[#201f24]"
                style={{ color: t.color }}
              >
                {t.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {entries.map(([scName, sc]) => {
            const rankMaxes = sc.rank_maxes || [];
            const info = getScenarioRankInfo(sc.score, rankMaxes, apiRanks);
            const achievedIdx = info
              ? tierList.findIndex((t) => t.name === info.name)
              : -1;
            return (
              <tr key={scName} className="border-b border-[#201f24] last:border-0">
                <td className="py-2.5 px-3.5 font-semibold text-[#f1ecff] whitespace-nowrap">{scName}</td>
                <td className="py-2.5 px-3.5 text-[#c4c8d0] whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold">
                      {(info ? info.displayScore : normalizeScenarioScore(sc.score, rankMaxes)).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}
                    </span>
                    {info && !info.isMax && (
                      <span className="text-[10.5px] text-[#5c5768]">{info.pct.toFixed(0)}%</span>
                    )}
                  </div>
                </td>
                {tierList.map((t, i) => {
                  const threshold = rankMaxes[i];
                  const isAchievedCol = i === achievedIdx;
                  return (
                    <td key={t.name} className="py-2.5 px-3.5 relative min-w-[70px]">
                      {isAchievedCol && info ? (
                        <div className="relative h-6 rounded-md overflow-hidden bg-[#201f24]">
                          <div
                            className="absolute inset-y-0 left-0 rounded-md"
                            style={{
                              width: `${Math.max(6, info.pct)}%`,
                              background: `linear-gradient(90deg, ${t.color}cc, ${t.color}66)`,
                            }}
                          />
                          <span className="relative z-10 flex items-center justify-center h-full text-[11px] font-bold text-[#f1ecff]">
                            {threshold ?? "—"}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[#5c5768] text-[12.5px]">{threshold ?? "—"}</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// Radar chart por subcategoria/cenário: mostra o índice do tier alcançado em
// cada eixo, no estilo do "Radar Chart" do Benchmark Tracker.
function KovaaksCategoryRadar({ scenarios, apiRanks }) {
  const entries = Object.entries(scenarios || {});
  if (entries.length === 0) return null;
  const tierList = getTierList(apiRanks);

  const data = entries.map(([scName, sc]) => {
    const rankMaxes = sc.rank_maxes || [];
    const info = getScenarioRankInfo(sc.score, rankMaxes, apiRanks);
    const idx = info ? Math.max(0, tierList.findIndex((t) => t.name === info.name) + 1) : 0;
    return { scenario: scName, tier: idx };
  });

  return (
    <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-4">
      <h4 className="text-sm font-bold text-[#f1ecff] m-0 mb-2">Radar Chart</h4>
      <ResponsiveContainer width="100%" height={320}>
        <RadarChart data={data} outerRadius="70%">
          <PolarGrid stroke="#201f24" />
          <PolarAngleAxis dataKey="scenario" tick={{ fill: "#9a95a8", fontSize: 10 }} />
          <PolarRadiusAxis
            domain={[0, tierList.length]}
            tick={{ fill: "#5c5768", fontSize: 9 }}
            tickFormatter={(v) => tierList[v - 1]?.name || (v === 0 ? "No Rank" : "")}
          />
          <Radar dataKey="tier" stroke="#a855f7" fill="#a855f7" fillOpacity={0.35} />
          <Tooltip
            contentStyle={{ background: "#0c0c0e", border: "1px solid #201f24", borderRadius: 8, fontSize: 12 }}
            formatter={(v) => tierList[v - 1]?.name || "No Rank"}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}

// Donut com a contagem de cenários por tier alcançado + barra com o tier de
// cada cenário — no estilo "Rank Distribution" + "Rank Performance".
function KovaaksRankDistribution({ scenarios, apiRanks }) {
  const entries = Object.entries(scenarios || {});
  if (entries.length === 0) return null;
  const tierList = getTierList(apiRanks);

  const counts = tierList.map((t) => ({ name: t.name, color: t.color, value: 0 }));
  const barData = [];
  for (const [scName, sc] of entries) {
    const rankMaxes = sc.rank_maxes || [];
    const info = getScenarioRankInfo(sc.score, rankMaxes, apiRanks);
    const idx = info ? tierList.findIndex((t) => t.name === info.name) : -1;
    if (idx >= 0) counts[idx].value += 1;
    barData.push({ scenario: scName, tier: idx + 1, color: idx >= 0 ? tierList[idx].color : "#5c5768" });
  }
  const nonZero = counts.filter((c) => c.value > 0);
  const total = entries.length;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-4">
        <h4 className="text-sm font-bold text-[#f1ecff] m-0 mb-2">Rank Distribution</h4>
        <div className="flex items-center gap-4">
          <ResponsiveContainer width={180} height={180}>
            <PieChart>
              <Pie
                data={nonZero.length ? nonZero : [{ name: "—", value: 1, color: "#201f24" }]}
                dataKey="value"
                nameKey="name"
                innerRadius={55}
                outerRadius={85}
                paddingAngle={nonZero.length > 1 ? 3 : 0}
                stroke="none"
              >
                {(nonZero.length ? nonZero : [{ color: "#201f24" }]).map((c, i) => (
                  <Cell key={i} fill={c.color} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ background: "#0c0c0e", border: "1px solid #201f24", borderRadius: 8, fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
          <div className="flex-1 flex flex-col gap-1.5">
            <div className="text-2xl font-extrabold text-[#f1ecff] leading-none">{total}</div>
            <div className="text-[11px] text-[#5c5768] mb-1.5">Scenarios</div>
            {tierList.map((t) => {
              const c = counts.find((x) => x.name === t.name);
              return (
                <div key={t.name} className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5" style={{ color: t.color }}>
                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: t.color }} />
                    {t.name}
                  </span>
                  <span className="text-[#9a95a8] font-semibold">{c ? c.value : 0}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-4">
        <h4 className="text-sm font-bold text-[#f1ecff] m-0 mb-2">Rank Performance</h4>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={barData} margin={{ left: 0, right: 8, top: 4, bottom: 40 }}>
            <CartesianGrid stroke="#201f24" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="scenario" tick={{ fill: "#5c5768", fontSize: 9 }} interval={0} angle={-35} textAnchor="end" height={60} />
            <YAxis
              domain={[0, tierList.length]}
              tick={{ fill: "#5c5768", fontSize: 9 }}
              tickFormatter={(v) => tierList[v - 1]?.name || ""}
              width={70}
            />
            <Tooltip contentStyle={{ background: "#0c0c0e", border: "1px solid #201f24", borderRadius: 8, fontSize: 12 }} />
            <Bar dataKey="tier" radius={[3, 3, 0, 0]}>
              {barData.map((d, i) => (
                <Cell key={i} fill={d.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function KovaaksBenchmarkGrid({ onSelect }) {
  const [filter, setFilter] = useState("");

  const q = filter.trim().toLowerCase();
  const filteredCategories = KOVAAKS_BENCHMARKS_BY_CATEGORY.map((cat) => ({
    ...cat,
    benchmarks: q
      ? cat.benchmarks.filter((b) => b.label.toLowerCase().includes(q))
      : cat.benchmarks,
  })).filter((cat) => cat.benchmarks.length > 0);

  return (
    <div>
      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <h3 className="text-sm font-bold text-[#f1ecff] m-0">Escolha um benchmark</h3>
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#5c5768] pointer-events-none" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filtrar por nome…"
            className="bg-[#0c0c0e] border border-[#201f24] text-[#f1ecff] rounded-[8px] py-1.5 pl-7 pr-3 text-xs outline-none focus:border-[#a855f7] w-[220px]"
          />
        </div>
      </div>

      {filteredCategories.length === 0 && (
        <div className="text-center text-[#5c5768] text-sm py-6">
          Nenhum benchmark da lista bate com "{filter}".
        </div>
      )}

      {filteredCategories.map((cat) => (
        <div key={cat.category} className="mb-5">
          <div className="flex items-center gap-2 mb-2.5">
            <h4 className="text-xs font-bold text-[#f1ecff] m-0 uppercase tracking-wide">{cat.category}</h4>
            <span className="text-[11px] text-[#5c5768] bg-[#0c0c0e] border border-[#201f24] px-1.5 py-0.5 rounded-full font-bold">
              {cat.benchmarks.length}
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cat.benchmarks.map((b) => (
              <button
                key={cat.category + "-" + b.id}
                onClick={() => onSelect(b.id)}
                className="text-left bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-4 flex flex-col gap-1 hover:border-[#a855f7] hover:bg-[#131315] transition-colors cursor-pointer"
              >
                <div className="font-bold text-[14px] text-[#f1ecff]">{b.label}</div>
              </button>
            ))}
          </div>
        </div>
      ))}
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
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  // --- Comparar com outro SteamID ------------------------------------------
  const [compareInput, setCompareInput] = useState("");
  const [loadingCompare, setLoadingCompare] = useState(false);
  const [compareError, setCompareError] = useState("");
  const [compareProfile, setCompareProfile] = useState(null);
  const [compareBenchmarkResult, setCompareBenchmarkResult] = useState(null);

  async function callLookup(input, benchmarkId) {
    const { data, error: fnError } = await supabase.functions.invoke("kovaaks-lookup", {
      body: { steamInput: input.trim(), benchmarkId: benchmarkId || undefined },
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
    setCompareProfile(null);
    setCompareBenchmarkResult(null);
    setCompareInput("");

    try {
      const data = await callLookup(steamInput, null);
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
    setCompareProfile(null);
    setCompareBenchmarkResult(null);
    setCompareInput("");

    try {
      const data = await callLookup(steamInput, benchmarkId);
      setBenchmarkResult(data.benchmark);
      setLastUpdated(Date.now());
    } catch (err) {
      console.error(err);
      setError(err.message || "Erro ao buscar o benchmark. Tente novamente em instantes.");
    } finally {
      setLoadingBenchmark(false);
    }
  }

  // ==========================================================================
  // Atualização automática em tempo real: a cada POLL_INTERVAL_MS, refaz a
  // consulta pra API do KovaaK's em segundo plano (sem mostrar o loading de
  // tela cheia) e atualiza a tabela/gráficos com a pontuação mais recente —
  // sem precisar dar F5. Os refs evitam recriar o timer toda vez que o
  // usuário digita no campo de comparação.
  // ==========================================================================
  const compareInputRef = useRef(compareInput);
  const compareProfileRef = useRef(compareProfile);
  useEffect(() => { compareInputRef.current = compareInput; }, [compareInput]);
  useEffect(() => { compareProfileRef.current = compareProfile; }, [compareProfile]);

  async function refreshBenchmarkInBackground() {
    if (selectedBenchmarkId == null || !steamInput.trim()) return;
    setRefreshing(true);
    try {
      const data = await callLookup(steamInput, selectedBenchmarkId);
      setBenchmarkResult(data.benchmark);
      setLastUpdated(Date.now());
    } catch (err) {
      console.error("Falha ao atualizar benchmark em segundo plano:", err);
    } finally {
      setRefreshing(false);
    }

    if (compareProfileRef.current && compareInputRef.current.trim()) {
      try {
        const cdata = await callLookup(compareInputRef.current, selectedBenchmarkId);
        setCompareProfile(cdata.steam);
        setCompareBenchmarkResult(cdata.benchmark);
      } catch (err) {
        console.error("Falha ao atualizar comparação em segundo plano:", err);
      }
    }
  }

  const refreshRef = useRef(refreshBenchmarkInBackground);
  useEffect(() => {
    refreshRef.current = refreshBenchmarkInBackground;
  });

  useEffect(() => {
    if (selectedBenchmarkId == null || !steamProfile) return;

    const POLL_INTERVAL_MS = 30000; // 30s
    let cancelled = false;
    let timeoutId = setTimeout(function tick() {
      if (cancelled) return;
      refreshRef.current().finally(() => {
        if (!cancelled) timeoutId = setTimeout(tick, POLL_INTERVAL_MS);
      });
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [selectedBenchmarkId, steamProfile]);

  async function handleCompareSubmit(e) {
    e.preventDefault();
    if (!compareInput.trim() || selectedBenchmarkId == null) return;
    setLoadingCompare(true);
    setCompareError("");
    setCompareProfile(null);
    setCompareBenchmarkResult(null);

    try {
      const data = await callLookup(compareInput, selectedBenchmarkId);
      setCompareProfile(data.steam);
      setCompareBenchmarkResult(data.benchmark);
      if (!data.benchmark) {
        setCompareError("Esse SteamID ainda não tem resultados registrados para esse benchmark.");
      }
    } catch (err) {
      console.error(err);
      setCompareError(err.message || "Erro ao buscar o SteamID de comparação.");
    } finally {
      setLoadingCompare(false);
    }
  }

  function clearCompare() {
    setCompareInput("");
    setCompareProfile(null);
    setCompareBenchmarkResult(null);
    setCompareError("");
  }

  function handleBackToGrid() {
    setSelectedBenchmarkId(null);
    setBenchmarkResult(null);
    setError("");
    clearCompare();
  }

  const categories = benchmarkResult?.categories ? Object.entries(benchmarkResult.categories) : [];
  const compareCategories = compareBenchmarkResult?.categories
    ? Object.fromEntries(Object.entries(compareBenchmarkResult.categories))
    : {};
  const selectedBenchmarkLabel =
    KOVAAKS_BENCHMARKS_BY_CATEGORY.flatMap((c) => c.benchmarks).find((b) => b.id === selectedBenchmarkId)?.label ||
    (selectedBenchmarkId != null ? `Benchmark #${selectedBenchmarkId}` : "");

  // Junta todos os cenários de todas as categorias num único objeto pra
  // alimentar o radar chart e o rank distribution (visão geral do benchmark).
  const allScenarios = useMemo(() => {
    const merged = {};
    for (const [, catData] of categories) {
      Object.assign(merged, catData.scenarios || {});
    }
    return merged;
  }, [categories]);

  return (
    <div className="max-w-[1180px] mx-auto">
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
              clearCompare();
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
          <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
            <button
              onClick={handleBackToGrid}
              className="inline-flex items-center gap-1.5 text-xs text-[#9a95a8] hover:text-[#f1ecff] font-semibold cursor-pointer"
            >
              <ArrowRight size={13} className="rotate-180" /> Voltar para a lista de benchmarks
            </button>

            {!loadingBenchmark && benchmarkResult && (
              <form onSubmit={handleCompareSubmit} className="flex gap-2 flex-wrap items-center">
                <div className="relative">
                  <Users size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#5c5768] pointer-events-none" />
                  <input
                    type="text"
                    value={compareInput}
                    onChange={(e) => setCompareInput(e.target.value)}
                    placeholder="Compare with Steam ID"
                    className="bg-[#0c0c0e] border border-[#201f24] text-[#f1ecff] rounded-[8px] py-1.5 pl-7 pr-3 text-xs outline-none focus:border-[#a855f7] w-[190px]"
                  />
                </div>
                {compareProfile ? (
                  <button
                    type="button"
                    onClick={clearCompare}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#5c5768] hover:text-[#f1ecff] cursor-pointer"
                  >
                    <X size={12} /> Remover
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={loadingCompare || !compareInput.trim()}
                    className="inline-flex items-center gap-1.5 bg-[#201f24] text-[#f1ecff] rounded-[8px] px-3 py-1.5 text-xs font-semibold cursor-pointer hover:bg-[#2a2830] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {loadingCompare ? <Loader2 size={12} className="animate-spin" /> : <Search size={12} />}
                    Comparar
                  </button>
                )}
              </form>
            )}
          </div>

          {compareError && (
            <div className="flex items-start gap-2.5 bg-[#2a1414] border border-[#5c2323] text-[#ff9a9a] rounded-[10px] px-4 py-2.5 text-xs mb-4">
              <ShieldAlert size={14} className="flex-shrink-0 mt-0.5" />
              {compareError}
            </div>
          )}

          {compareProfile && compareBenchmarkResult && (
            <div className="bg-[#0c0c0e] border border-[#a855f7]/40 rounded-[10px] p-4 flex items-center gap-3 mb-6 flex-wrap">
              {compareProfile.avatarFull && (
                <img src={compareProfile.avatarFull} alt={compareProfile.personaName} className="w-10 h-10 rounded-[8px] border border-[#201f24]" />
              )}
              <div className="flex-1 min-w-[160px]">
                <div className="text-[11px] text-[#5c5768] font-semibold uppercase tracking-wide">Comparando com</div>
                <div className="text-sm font-bold text-[#f1ecff]">{compareProfile.personaName}</div>
              </div>
              <div className="text-right">
                <div className="text-[10.5px] text-[#5c5768] font-semibold uppercase tracking-wide">Progresso</div>
                <div className="text-sm font-extrabold text-[#a855f7]">
                  {Number(compareBenchmarkResult.benchmark_progress ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}
                </div>
              </div>
            </div>
          )}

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

              <div className="flex items-center justify-end gap-3 mb-6 -mt-3 text-[11px] text-[#5c5768]">
                {refreshing ? (
                  <span className="inline-flex items-center gap-1.5 text-[#a855f7]">
                    <RefreshCw size={11} className="animate-spin" /> Atualizando pontuação…
                  </span>
                ) : (
                  lastUpdated && (
                    <span>
                      Atualizado às {new Date(lastUpdated).toLocaleTimeString("pt-BR")} · atualiza sozinho a cada 30s
                    </span>
                  )
                )}
                <button
                  type="button"
                  onClick={refreshBenchmarkInBackground}
                  disabled={refreshing}
                  className="inline-flex items-center gap-1 font-semibold text-[#9a95a8] hover:text-[#f1ecff] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Atualizar agora"
                >
                  <RefreshCw size={12} className={refreshing ? "animate-spin" : ""} /> Atualizar agora
                </button>
              </div>

              <div className="mb-6">
                <KovaaksCategoryRadar scenarios={allScenarios} apiRanks={benchmarkResult.ranks} />
              </div>

              <div className="mb-6">
                <KovaaksRankDistribution scenarios={allScenarios} apiRanks={benchmarkResult.ranks} />
              </div>

              <div className="flex flex-col gap-6">
                {categories.map(([catName, catData]) => {
                  const compareScenarios = compareCategories[catName]?.scenarios || {};
                  return (
                    <section key={catName}>
                      <div className="flex items-center justify-between py-3 px-0.5 border-b border-[#201f24] mb-2">
                        <h3 className="text-[15px] font-bold m-0">{catName}</h3>
                        <span className="text-xs text-[#5c5768] font-semibold">
                          Rank #{catData.category_rank ?? "—"}
                        </span>
                      </div>
                      <KovaaksScenarioTable scenarios={catData.scenarios} apiRanks={benchmarkResult.ranks} />

                      {compareBenchmarkResult && Object.keys(compareScenarios).length > 0 && (
                        <div className="mt-2">
                          <div className="text-[11px] text-[#a855f7] font-semibold mb-1.5 flex items-center gap-1.5">
                            <Users size={11} /> {compareProfile.personaName}
                          </div>
                          <KovaaksScenarioTable scenarios={compareScenarios} apiRanks={compareBenchmarkResult.ranks} />
                        </div>
                      )}
                    </section>
                  );
                })}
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
        exibidos vêm direto do benchmark escolhido (ex.: Bronze/Silver/.../Acolyte/Transcendent para
        benchmarks Aimerz+, ou o sistema padrão Bronze→Grandmaster nos demais). O radar, o donut de
        distribuição e o gráfico de performance são calculados a partir dos seus próprios cenários —
        o KovaaK's não expõe publicamente estatísticas globais (distribuição entre todos os
        jogadores, heatmap de cenários, distribuição de sensibilidade/FPS) fora do site oficial, então
        essas visões "globais" específicas não são reproduzidas aqui com dados reais.
      </p>
    </div>
  );
}

// ============================================================================
// Análise de Vídeo (IA) — o jogador manda um vídeo curto de gameplay/treino
// e a IA (Gemini, que consegue "assistir" o vídeo de verdade) aponta os
// erros de mira observados e sugere uma rotina de treino em cima disso.
// Chama a Edge Function "analyze-video-clip" via multipart/form-data.
// ============================================================================

const MAX_VIDEO_MB = 80;
const RECOMMENDED_MAX_SECONDS = 60;

function formatBytes(bytes) {
  if (!bytes) return "0 MB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function IAVideoAnalyzer() {
  const { content: protectedContent } = useProtectedContent();
  const CATEGORIES = protectedContent?.categories || [];
  const [videoFile, setVideoFile] = useState(null);
  const [videoUrl, setVideoUrl] = useState(null);
  const [videoDuration, setVideoDuration] = useState(null);
  const [context, setContext] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const fileInputRef = useRef(null);

  function resetVideo() {
    setVideoFile(null);
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(null);
    setVideoDuration(null);
    setResult(null);
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setResult(null);

    if (!file.type.startsWith("video/")) {
      setError("Selecione um arquivo de vídeo válido (mp4, webm, mov...).");
      return;
    }
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
      setError(`O vídeo tem ${formatBytes(file.size)}. O limite é ${MAX_VIDEO_MB} MB — corte ou comprima o clipe.`);
      return;
    }

    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const url = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoUrl(url);
    setVideoDuration(null);
  }

  function handleLoadedMetadata(e) {
    setVideoDuration(e.target.duration);
  }

  async function handleAnalyze() {
    if (!videoFile) return;
    setAnalyzing(true);
    setError("");
    setResult(null);

    try {
      const formData = new FormData();
      formData.append("video", videoFile);
      formData.append("context", context.trim());

      const { data, error: fnError } = await supabase.functions.invoke("analyze-video-clip", {
        body: formData,
      });

      if (fnError || data?.error) {
        const code = data?.error || fnError?.message || "UNKNOWN";
        if (code === "MISSING_GEMINI_API_KEY") {
          throw new Error(
            "A função de análise de vídeo ainda não está configurada (falta a secret GEMINI_API_KEY no Supabase)."
          );
        }
        if (code === "VIDEO_TOO_LARGE") {
          throw new Error("O vídeo é muito grande pro servidor processar. Tente um clipe mais curto.");
        }
        throw new Error("Não foi possível analisar o vídeo agora. Tente novamente em instantes.");
      }

      setResult(data);
    } catch (err) {
      console.error(err);
      setError(err.message || "Erro ao analisar o vídeo.");
    } finally {
      setAnalyzing(false);
    }
  }

  const durationWarning =
    videoDuration != null && videoDuration > RECOMMENDED_MAX_SECONDS
      ? `Esse clipe tem ${Math.round(videoDuration)}s. Clipes de até ${RECOMMENDED_MAX_SECONDS}s tendem a processar mais rápido e com análise mais focada.`
      : null;

  const showUploadForm = !analyzing && !result;

  return (
    <div>
      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 mb-6">
        <h2 className="text-[17px] font-bold m-0 mb-1 flex items-center gap-2">
          <Video size={18} className="text-[#a855f7]" /> Análise de Vídeo (IA)
        </h2>
        <p className="text-[#5c5768] text-[13px] m-0">
          Envie um clipe curto (recomendado: 15–{RECOMMENDED_MAX_SECONDS}s) de uma sessão de treino ou
          gameplay. A IA assiste ao vídeo e aponta padrões de erro na sua mira — overshoot,
          microajustes, tempo de reação, tracking, etc.
        </p>
      </div>

      {!videoFile && (
        <div
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          className="flex flex-col items-center justify-center gap-2.5 bg-[#0c0c0e] border border-dashed border-[#201f24] hover:border-[#a855f7] rounded-[10px] p-10 cursor-pointer transition-colors text-center"
        >
          <UploadCloud size={28} className="text-[#5c5768]" />
          <div className="text-sm font-semibold text-[#f1ecff]">Clique para escolher um vídeo</div>
          <div className="text-xs text-[#5c5768]">MP4, WebM ou MOV — até {MAX_VIDEO_MB} MB</div>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 bg-[#2a1414] border border-[#5c2323] text-[#ff9a9a] rounded-[10px] px-4 py-3 text-sm mt-4">
          <ShieldAlert size={16} className="flex-shrink-0 mt-0.5" /> {error}
        </div>
      )}

      {videoFile && (
        <div className="mt-5 flex flex-col gap-4">
          {showUploadForm && (
            <>
              <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-4">
                <video
                  src={videoUrl}
                  controls
                  onLoadedMetadata={handleLoadedMetadata}
                  className="w-full max-h-[360px] rounded-[8px] bg-black"
                />
                <div className="flex items-center justify-between mt-3 flex-wrap gap-2">
                  <div className="text-xs text-[#9a95a8] truncate">
                    {videoFile.name} · {formatBytes(videoFile.size)}
                    {videoDuration != null && ` · ${Math.round(videoDuration)}s`}
                  </div>
                  <button
                    onClick={resetVideo}
                    className="text-xs font-semibold text-[#9a95a8] hover:text-[#f1ecff] bg-transparent border-none cursor-pointer flex-shrink-0"
                  >
                    Trocar vídeo
                  </button>
                </div>
                {durationWarning && (
                  <div className="flex items-start gap-2 text-[11px] text-[#c9a227] mt-3">
                    <Clock size={13} className="flex-shrink-0 mt-0.5" /> {durationWarning}
                  </div>
                )}
              </div>

              <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-4">
                <label className="text-xs font-semibold text-[#c4c8d0] block mb-2">
                  Contexto (opcional)
                </label>
                <textarea
                  value={context}
                  onChange={(e) => setContext(e.target.value)}
                  placeholder="Ex: sinto que erro flicks rápidos e travo em alvos que se movem devagar..."
                  rows={3}
                  className="w-full bg-[#000000] border border-[#201f24] text-[#f1ecff] rounded-[9px] py-2.5 px-3.5 text-sm outline-none focus:border-[#a855f7] transition-colors resize-none"
                />
              </div>

              <button
                onClick={handleAnalyze}
                disabled={analyzing}
                className="inline-flex items-center justify-center gap-2 bg-[#a855f7] text-white rounded-[9px] px-4 py-2.5 text-sm font-semibold cursor-pointer hover:bg-[#9333ea] transition-colors disabled:opacity-50 disabled:cursor-not-allowed self-start"
              >
                <Video size={15} />
                Analisar vídeo com IA
              </button>
            </>
          )}

          {analyzing && (
            <div className="flex flex-col items-center justify-center gap-3 bg-[#0c0c0e] border border-[#201f24] rounded-[10px] py-14">
              <Loader2 size={22} className="animate-spin text-[#a855f7]" />
              <div className="text-sm font-semibold text-[#f1ecff]">Analisando vídeo com IA…</div>
              <div className="text-xs text-[#5c5768]">Isso pode levar alguns instantes.</div>
            </div>
          )}

          {result && (
            <div className="flex flex-col gap-4">
              <button
                onClick={resetVideo}
                className="inline-flex items-center gap-2 text-xs font-semibold text-[#9a95a8] hover:text-[#f1ecff] bg-[#0c0c0e] border border-[#201f24] rounded-[9px] px-3.5 py-2 cursor-pointer transition-colors self-start"
              >
                <RefreshCw size={13} /> Reiniciar análise
              </button>

              <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5">
              <h3 className="text-sm font-bold text-[#f1ecff] m-0 mb-2">Diagnóstico</h3>
              <p className="text-[13px] text-[#c4c8d0] mb-4">{result.diagnosis}</p>

              {Array.isArray(result.mistakes) && result.mistakes.length > 0 && (
                <>
                  <h3 className="text-sm font-bold text-[#f1ecff] m-0 mb-3">Erros identificados</h3>
                  <div className="flex flex-col gap-2 mb-5">
                    {result.mistakes.map((m, i) => (
                      <div key={i} className="bg-[#000000] border border-[#201f24] rounded-[9px] p-3.5">
                        <div className="flex items-center gap-2 mb-1">
                          <AlertTriangle size={13} className="text-[#c9a227] flex-shrink-0" />
                          {m.moment && (
                            <span className="text-[11px] font-bold text-[#9a95a8]">{m.moment}</span>
                          )}
                        </div>
                        <div className="text-[13px] text-[#f1ecff] font-semibold mb-1">{m.issue}</div>
                        {m.howToFix && <div className="text-xs text-[#9a95a8]">{m.howToFix}</div>}
                      </div>
                    ))}
                  </div>
                </>
              )}

              <h3 className="text-sm font-bold text-[#f1ecff] m-0 mb-3">Rotina sugerida</h3>
              <div className="flex flex-col gap-3 mb-2">
                {(result.routine || []).map((d, i) => {
                  const local = findLocalSuggestions(d.focus, CATEGORIES);
                  return (
                    <div key={i} className="bg-[#000000] border border-[#201f24] rounded-[9px] p-4">
                      <div className="flex items-center gap-2 flex-wrap mb-1.5">
                        <span className="text-xs font-bold text-[#a855f7]">{d.day}</span>
                        <span className="text-[13px] font-bold text-[#f1ecff]">{d.title || d.focus}</span>
                        {d.duration && <span className="text-[11px] text-[#5c5768] ml-auto">{d.duration}</span>}
                      </div>
                      {d.notes && <p className="text-xs text-[#9a95a8] m-0 mb-2">{d.notes}</p>}
                      {Array.isArray(d.scenarios) && d.scenarios.length > 0 && (
                        <ul className="text-xs text-[#c4c8d0] pl-4 m-0 mb-2">
                          {d.scenarios.map((s, si) => <li key={si}>{s}</li>)}
                        </ul>
                      )}
                      {local && (
                        <div className="mt-2 pt-2 border-t border-[#201f24]">
                          <div className="text-[11px] text-[#5c5768] font-semibold mb-1.5">
                            Playlists deste site pra treinar "{local.localCat}":
                          </div>
                          <div className="flex flex-col gap-1.5">
                            {local.rows.map((row, ri) => (
                              <div key={ri} className="flex items-center gap-1.5">
                                <code className="text-[11px] text-[#9a95a8] bg-[#0c0c0e] border border-[#201f24] rounded-md px-2 py-1 truncate flex-1">
                                  {row.code}
                                </code>
                                <CopyButton code={row.code} />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {result.tips && (
                <div className="flex items-start gap-2.5 bg-[#a855f7]/[0.08] border border-[#a855f7]/[0.25] text-[#e9d5ff] rounded-[9px] px-4 py-3 text-xs mt-3">
                  {result.tips}
                </div>
              )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// Gerador de Rotina Pessoal (IA) — usa o mesmo fluxo de busca de perfil/
// benchmark do KovaaK's (Steam -> kovaaks-lookup) pra pegar os scores reais
// do jogador, calcula em quais categorias ele está mais fraco e manda esse
// resumo pra uma Edge Function ("analyze-routine") que chama a IA e devolve
// um diagnóstico + rotina de treino sugerida. Se a função de IA ainda não
// estiver configurada (precisa da secret GEMINI_API_KEY no Supabase), o
// gerador cai automaticamente num modo local: monta a rotina só com base nas
// categorias mais fracas, cruzando com as playlists reais já cadastradas
// neste site.
// ============================================================================

// Mapeia nomes de categoria que vêm da API do KovaaK's (em inglês, variam
// por benchmark) pras categorias de playlist já existentes neste site.
const LOCAL_CATEGORY_KEYWORDS = [
  { cat: "Tracking", keywords: ["track", "smooth", "control", "ground"] },
  { cat: "Dynamic", keywords: ["dynamic", "switch", "evasive"] },
  { cat: "Precisão", keywords: ["static", "precision", "click", "target"] },
  { cat: "Velocidade", keywords: ["speed", "flick"] },
  { cat: "Reação", keywords: ["reactive", "reaction"] },
  { cat: "Microajustes", keywords: ["micro", "correction"] },
];

function findLocalSuggestions(apiCategoryName, categories) {
  const lower = (apiCategoryName || "").toLowerCase();
  const match = LOCAL_CATEGORY_KEYWORDS.find((m) => m.keywords.some((k) => lower.includes(k)));
  if (!match) return null;
  const catData = (categories || []).find((c) => c.cat === match.cat);
  if (!catData) return null;
  return { localCat: match.cat, rows: catData.rows.slice(0, 3) };
}

// Fração de progresso (0 a 1) dentro do cenário: tier atual + progresso
// dentro do tier, dividido pelo total de tiers do benchmark. Serve pra
// comparar o quão "avançado" o jogador está em cenários/categorias
// diferentes, mesmo com sistemas de rank diferentes entre benchmarks.
function scenarioProgressFraction(sc) {
  const rankMaxes = sc?.rank_maxes || [];
  if (!rankMaxes.length) return null;
  const s = normalizeScenarioScore(sc.score, rankMaxes);
  let tierIdx = 0;
  for (let i = 0; i < rankMaxes.length; i++) if (s >= rankMaxes[i]) tierIdx = i + 1;
  const prevMax = tierIdx > 0 ? rankMaxes[tierIdx - 1] : 0;
  const nextMax = rankMaxes[tierIdx] ?? null;
  const withinTierPct =
    nextMax != null ? Math.max(0, Math.min(1, (s - prevMax) / (nextMax - prevMax))) : 1;
  return Math.min(1, (tierIdx + withinTierPct) / rankMaxes.length);
}

function computeWeaknessSummary(categories) {
  const entries = Object.entries(categories || {});
  return entries
    .map(([catName, catData]) => {
      const scenarios = Object.entries(catData?.scenarios || {});
      let total = 0;
      let count = 0;
      scenarios.forEach(([, sc]) => {
        const frac = scenarioProgressFraction(sc);
        if (frac !== null) {
          total += frac;
          count += 1;
        }
      });
      return {
        category: catName,
        avgProgress: count ? total / count : null,
        scenarioCount: count,
      };
    })
    .filter((c) => c.avgProgress !== null)
    .sort((a, b) => a.avgProgress - b.avgProgress);
}

// Rotina de fallback (sem IA): pega as categorias mais fracas e monta um
// plano simples de 3 dias cruzando com playlists reais do site.
function buildLocalRoutine(weakness) {
  const picks = weakness.slice(0, 3);
  return picks.map((w, i) => ({
    day: `Dia ${i + 1}`,
    focus: w.category,
    duration: "30–40 min",
    notes: `Categoria com menor progresso no benchmark (${Math.round(w.avgProgress * 100)}% dos tiers).`,
    scenarios: [],
  }));
}

function IARoutineGenerator() {
  const { content: protectedContent } = useProtectedContent();
  const CATEGORIES = protectedContent?.categories || [];
  const [steamInput, setSteamInput] = useState("");
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [loadingBenchmark, setLoadingBenchmark] = useState(false);
  const [error, setError] = useState("");
  const [steamProfile, setSteamProfile] = useState(null);
  const [selectedBenchmarkId, setSelectedBenchmarkId] = useState(null);
  const [benchmarkResult, setBenchmarkResult] = useState(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [aiFallback, setAiFallback] = useState(false);
  const [aiError, setAiError] = useState("");

  async function callLookup(input, benchmarkId) {
    const { data, error: fnError } = await supabase.functions.invoke("kovaaks-lookup", {
      body: { steamInput: input.trim(), benchmarkId: benchmarkId || undefined },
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
    setAiResult(null);
    setAiError("");

    try {
      const data = await callLookup(steamInput, null);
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
    setAiResult(null);
    setAiError("");

    try {
      const data = await callLookup(steamInput, benchmarkId);
      setBenchmarkResult(data.benchmark);
    } catch (err) {
      console.error(err);
      setError(err.message || "Erro ao buscar o benchmark. Tente novamente em instantes.");
    } finally {
      setLoadingBenchmark(false);
    }
  }

  const weakness = useMemo(
    () => (benchmarkResult?.categories ? computeWeaknessSummary(benchmarkResult.categories) : []),
    [benchmarkResult]
  );

  const selectedBenchmarkLabel =
    KOVAAKS_BENCHMARKS_BY_CATEGORY.flatMap((c) => c.benchmarks).find((b) => b.id === selectedBenchmarkId)?.label ||
    (selectedBenchmarkId != null ? `Benchmark #${selectedBenchmarkId}` : "");

  async function handleAnalyze() {
    if (weakness.length === 0) return;
    setAnalyzing(true);
    setAiError("");
    setAiResult(null);
    setAiFallback(false);

    try {
      const { data, error: fnError } = await supabase.functions.invoke("analyze-routine", {
        body: {
          playerName: steamProfile?.personaName,
          benchmarkLabel: selectedBenchmarkLabel,
          summary: weakness.slice(0, 6).map((w) => ({
            category: w.category,
            progressPct: Math.round(w.avgProgress * 100),
            scenarioCount: w.scenarioCount,
          })),
        },
      });

      // supabase-js não devolve o corpo JSON de erro em `data` quando a
      // function responde com status != 2xx — o corpo fica escondido dentro
      // de `fnError.context` (a Response bruta). Tentamos ler ele aqui pra
      // não perder o motivo real da falha (ex: "MISSING_GEMINI_API_KEY").
      let errorCode = data?.error || null;
      if (!errorCode && fnError) {
        errorCode = fnError.message || "AI_UNAVAILABLE";
        try {
          if (fnError.context && typeof fnError.context.json === "function") {
            const body = await fnError.context.json();
            if (body?.error) errorCode = body.error;
          }
        } catch {
          // corpo não era JSON ou já foi consumido — mantém o que já temos
        }
      }

      if (errorCode) throw new Error(errorCode);
      setAiResult(data);
    } catch (err) {
      console.error(err);
      // Fallback local: a Edge Function de IA ainda não está configurada
      // (precisa da secret GEMINI_API_KEY), ainda não foi re-deployada com o
      // código novo, ou falhou por outro motivo — gera uma rotina simples só
      // com os dados reais que já temos, e mostra o código do erro real pra
      // facilitar o diagnóstico (confira também os logs da function no
      // painel do Supabase: Edge Functions > analyze-routine > Logs).
      setAiFallback(true);
      setAiError(err.message || "AI_UNAVAILABLE");
      setAiResult({
        diagnosis:
          "Análise por IA indisponível no momento. Gerando uma rotina baseada direto nas suas categorias com menor progresso no benchmark.",
        routine: buildLocalRoutine(weakness),
        tips: "Foque uma categoria por sessão e reavalie seu progresso nesse mesmo benchmark depois de 1-2 semanas.",
      });
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <div>
      <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 mb-6">
        <h2 className="text-[17px] font-bold m-0 mb-1">Gerador de Rotina Pessoal (IA)</h2>
        <p className="text-[#5c5768] text-[13px] m-0">
          Cole seu link da Steam, escolha um benchmark real do KovaaK's, e a IA analisa seus scores
          pra apontar onde você está errando e montar uma rotina de treino com mapas e cenários
          sugeridos.
        </p>
      </div>

      {!steamProfile && (
        <form onSubmit={handleSearchProfile} className="flex gap-2.5 flex-wrap bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5">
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
        <div className="flex items-start gap-2.5 bg-[#2a1414] border border-[#5c2323] text-[#ff9a9a] rounded-[10px] px-4 py-3 text-sm mt-4">
          <ShieldAlert size={16} className="flex-shrink-0 mt-0.5" /> {error}
        </div>
      )}

      {steamProfile && (
        <div className="mt-5">
          <div className="flex items-center gap-3 bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-4 mb-5">
            {steamProfile.avatarFull && (
              <img src={steamProfile.avatarFull} alt="" className="w-11 h-11 rounded-full border border-[#201f24]" />
            )}
            <div className="min-w-0 flex-1">
              <div className="font-bold text-[#f1ecff] text-sm truncate">{steamProfile.personaName}</div>
              <div className="text-xs text-[#5c5768] truncate">{steamProfile.profileUrl}</div>
            </div>
            <button
              onClick={() => {
                setSteamProfile(null);
                setSelectedBenchmarkId(null);
                setBenchmarkResult(null);
                setAiResult(null);
              }}
              className="text-xs font-semibold text-[#9a95a8] hover:text-[#f1ecff] bg-transparent border-none cursor-pointer flex-shrink-0"
            >
              Trocar perfil
            </button>
          </div>

          {selectedBenchmarkId === null && <KovaaksBenchmarkGrid onSelect={handleSelectBenchmark} />}

          {selectedBenchmarkId !== null && (
            <div>
              <button
                onClick={() => {
                  setSelectedBenchmarkId(null);
                  setBenchmarkResult(null);
                  setAiResult(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9a95a8] hover:text-[#f1ecff] bg-transparent border-none cursor-pointer mb-4"
              >
                <ArrowRight size={13} className="rotate-180" /> Voltar para a lista de benchmarks
              </button>

              {loadingBenchmark && (
                <div className="flex items-center gap-2 text-[#9a95a8] text-sm py-8 justify-center">
                  <Loader2 size={16} className="animate-spin" /> Carregando resultados de {selectedBenchmarkLabel}…
                </div>
              )}

              {!loadingBenchmark && benchmarkResult && weakness.length > 0 && (
                <>
                  <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5 mb-5">
                    <h3 className="text-sm font-bold text-[#f1ecff] m-0 mb-3">Categorias com menor progresso</h3>
                    <div className="flex flex-col gap-2 mb-4">
                      {weakness.slice(0, 6).map((w) => (
                        <div key={w.category} className="flex items-center gap-3">
                          <div className="w-28 flex-shrink-0 text-xs text-[#c4c8d0] truncate">{w.category}</div>
                          <div className="flex-1 h-1.5 rounded-full bg-[#201f24] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${Math.round(w.avgProgress * 100)}%`, background: "linear-gradient(90deg, #7c3aed, #c084fc)" }}
                            />
                          </div>
                          <div className="w-10 text-right text-xs font-bold text-[#9a95a8]">{Math.round(w.avgProgress * 100)}%</div>
                        </div>
                      ))}
                    </div>
                    <button
                      onClick={handleAnalyze}
                      disabled={analyzing}
                      className="inline-flex items-center gap-2 bg-[#a855f7] text-white rounded-[9px] px-4 py-2.5 text-sm font-semibold cursor-pointer hover:bg-[#9333ea] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {analyzing ? <Loader2 size={15} className="animate-spin" /> : <Users size={15} />}
                      Analisar com IA e gerar rotina
                    </button>
                  </div>

                  {aiResult && (
                    <div className="bg-[#0c0c0e] border border-[#201f24] rounded-[10px] p-5">
                      {aiFallback && (
                        <div className="flex items-start gap-2.5 bg-[#2a1414] border border-[#5c2323] text-[#ff9a9a] rounded-[10px] px-4 py-3 text-xs mb-4">
                          <ShieldAlert size={14} className="flex-shrink-0 mt-0.5" />
                          <div>
                            <div>{aiResult.diagnosis}</div>
                            {aiError && (
                              <div className="mt-1.5 text-[#c98a8a]">
                                Detalhe técnico: <code className="bg-black/30 rounded px-1 py-0.5">{aiError}</code>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                      {!aiFallback && (
                        <>
                          <h3 className="text-sm font-bold text-[#f1ecff] m-0 mb-2">Diagnóstico</h3>
                          <p className="text-[13px] text-[#c4c8d0] mb-4">{aiResult.diagnosis}</p>
                        </>
                      )}

                      <h3 className="text-sm font-bold text-[#f1ecff] m-0 mb-3">Rotina sugerida</h3>
                      <div className="flex flex-col gap-3 mb-4">
                        {(aiResult.routine || []).map((d, i) => {
                          const local = findLocalSuggestions(d.focus, CATEGORIES);
                          return (
                            <div key={i} className="bg-[#000000] border border-[#201f24] rounded-[9px] p-4">
                              <div className="flex items-center gap-2 flex-wrap mb-1.5">
                                <span className="text-xs font-bold text-[#a855f7]">{d.day}</span>
                                <span className="text-[13px] font-bold text-[#f1ecff]">{d.title || d.focus}</span>
                                {d.duration && <span className="text-[11px] text-[#5c5768] ml-auto">{d.duration}</span>}
                              </div>
                              {d.notes && <p className="text-xs text-[#9a95a8] m-0 mb-2">{d.notes}</p>}
                              {Array.isArray(d.scenarios) && d.scenarios.length > 0 && (
                                <ul className="text-xs text-[#c4c8d0] pl-4 m-0 mb-2">
                                  {d.scenarios.map((s, si) => <li key={si}>{s}</li>)}
                                </ul>
                              )}
                              {local && (
                                <div className="mt-2 pt-2 border-t border-[#201f24]">
                                  <div className="text-[11px] text-[#5c5768] font-semibold mb-1.5">
                                    Playlists deste site pra treinar "{local.localCat}":
                                  </div>
                                  <div className="flex flex-col gap-1.5">
                                    {local.rows.map((row, ri) => (
                                      <div key={ri} className="flex items-center gap-1.5">
                                        <code className="text-[11px] text-[#9a95a8] bg-[#0c0c0e] border border-[#201f24] rounded-md px-2 py-1 truncate flex-1">
                                          {row.code}
                                        </code>
                                        <CopyButton code={row.code} />
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {aiResult.tips && (
                        <p className="text-[12px] text-[#5c5768] leading-relaxed border-t border-[#201f24] pt-3">
                          {aiResult.tips}
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}

              {!loadingBenchmark && benchmarkResult && weakness.length === 0 && (
                <div className="text-center text-[#5c5768] py-10 text-sm border border-[#201f24] rounded-[10px] bg-[#0c0c0e]">
                  Não encontramos cenários suficientes nesse benchmark pra calcular pontos fracos.
                </div>
              )}

              {!loadingBenchmark && !benchmarkResult && !error && (
                <div className="text-center text-[#5c5768] py-10 text-sm border border-[#201f24] rounded-[10px] bg-[#0c0c0e]">
                  Esse jogador ainda não tem resultados registrados para {selectedBenchmarkLabel}.
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// AimTrainingPlaylists — cuida só de bootstrap de sessão: no mount, se houver
// um token salvo, ele é SEMPRE reconfirmado com validate_session() no
// Postgres (nunca aceito "de cara" só por existir no localStorage). É essa
// reconfirmação no servidor que fecha o bypass antigo, onde bastava escrever
// um objeto local com o HWID atual pra passar pela checagem.
// ============================================================================
export default function AimTrainingPlaylists() {
  const [authenticated, setAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [entered, setEntered] = useState(false);
  const [sessionToken, setSessionToken] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const token = readStoredSessionToken();
      if (!token) {
        setCheckingSession(false);
        return;
      }

      // O dispositivo já foi validado (fingerprint difuso) no momento do
      // login, dentro de login_account/register_account. Aqui só
      // confirmamos que a sessão continua ativa e não foi revogada (ex:
      // dispositivo virou "blocked" depois, ou expirou).
      const ok = await revalidateSession(token);
      if (cancelled) return;
      if (ok) {
        setSessionToken(token);
        setAuthenticated(true);
        setTimeout(() => setEntered(true), 30);
      } else {
        clearStoredSessionToken();
      }
      setCheckingSession(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    if (sessionToken) {
      // revoga no banco — não é só limpar o navegador local.
      supabase.rpc("logout", { p_token: sessionToken }).catch(() => {});
    }
    clearStoredSessionToken();
    setEntered(false);
    setAuthenticated(false);
    setSessionToken(null);
  }

  if (checkingSession) {
    // Evita piscar a tela de login enquanto revalida a sessão no servidor.
    return <div className="min-h-screen bg-black" />;
  }

  if (!authenticated) {
    return (
      <LoginScreen
        onSuccess={(token) => {
          writeStoredSessionToken(token);
          setSessionToken(token);
          setAuthenticated(true);
          setTimeout(() => setEntered(true), 30);
        }}
      />
    );
  }

  return (
    <ContentProvider sessionToken={sessionToken}>
      <AuthenticatedApp entered={entered} onLogout={handleLogout} />
    </ContentProvider>
  );
}

// ============================================================================
// AuthenticatedApp — só é montado depois de sessão validada no servidor.
// CATEGORIES agora vem do ContentContext (buscado na Edge Function
// get-protected-content, que exige sessão válida), não mais de uma constante
// dentro do bundle público.
// ============================================================================
function AuthenticatedApp({ entered, onLogout }) {
  const { content, loading: contentLoading, error: contentError } = useProtectedContent();
  const CATEGORIES = content?.categories || [];

  const [page, setPage] = useState("playlists"); // playlists | sensitivity | resources | accel | rotina | aimlab | tracking | sensimatcher | kovaaks | fivemgen | iaroutine | iavideo
  const [search, setSearch] = useState("");
  const [activeCat, setActiveCat] = useState("all");
  const [view, setView] = useState("table");
  const [expanded, setExpanded] = useState({});
  const [lightbox, setLightbox] = useState(null);
  const navScroll = useDragScroll();
  const catScroll = useDragScroll();

  function openLightbox(src, alt) {
    setLightbox({ src, alt });
  }

  const totalCount = useMemo(
    () => CATEGORIES.reduce((sum, c) => sum + c.rows.length, 0),
    [CATEGORIES]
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
  }, [search, activeCat, CATEGORIES]);

  function toggleRow(key) {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  const handleLogout = onLogout;

  if (contentLoading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center text-[#9a95a8] text-sm gap-2">
        <Loader2 size={16} className="animate-spin" /> Carregando conteúdo...
      </div>
    );
  }
  if (contentError) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center text-[#9a95a8] text-sm">
        Não foi possível carregar o conteúdo agora. Tente recarregar a página.
      </div>
    );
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
              <button
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 text-[#5c5768] hover:text-[#f1ecff] font-semibold cursor-pointer transition-colors"
                title="Sair"
              >
                <LogOut size={14} /> Sair
              </button>
            </div>
          </div>

          <div
            {...navScroll}
            className="mt-4 flex flex-nowrap gap-2 overflow-x-auto pb-1 cursor-grab select-none scrollbar-none"
          >
            <button
              onClick={() => setPage("playlists")}
              className={
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors whitespace-nowrap flex-shrink-0 " +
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
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors whitespace-nowrap flex-shrink-0 " +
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
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors whitespace-nowrap flex-shrink-0 " +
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
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors whitespace-nowrap flex-shrink-0 " +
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
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors whitespace-nowrap flex-shrink-0 " +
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
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors whitespace-nowrap flex-shrink-0 " +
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
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors whitespace-nowrap flex-shrink-0 " +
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
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors whitespace-nowrap flex-shrink-0 " +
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
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors whitespace-nowrap flex-shrink-0 " +
                (page === "kovaaks"
                  ? "border-[#a855f7] text-[#f1ecff] bg-[#a855f7]/[0.15]"
                  : "border-[#201f24] text-[#9a95a8] bg-[#0c0c0e] hover:text-[#f1ecff]")
              }
            >
              Consultar Perfil
            </button>
            <button
              onClick={() => setPage("fivemgen")}
              className={
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors whitespace-nowrap flex-shrink-0 " +
                (page === "fivemgen"
                  ? "border-[#a855f7] text-[#f1ecff] bg-[#a855f7]/[0.15]"
                  : "border-[#201f24] text-[#9a95a8] bg-[#0c0c0e] hover:text-[#f1ecff]")
              }
            >
              Gerador Sensi FiveM
            </button>
            <button
              onClick={() => setPage("iaroutine")}
              className={
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors whitespace-nowrap flex-shrink-0 " +
                (page === "iaroutine"
                  ? "border-[#a855f7] text-[#f1ecff] bg-[#a855f7]/[0.15]"
                  : "border-[#201f24] text-[#9a95a8] bg-[#0c0c0e] hover:text-[#f1ecff]")
              }
            >
              Rotina com IA
            </button>
            <button
              onClick={() => setPage("iavideo")}
              className={
                "inline-flex items-center gap-1.5 border rounded-[9px] px-3.5 py-2 text-[13px] font-semibold cursor-pointer transition-colors whitespace-nowrap flex-shrink-0 " +
                (page === "iavideo"
                  ? "border-[#a855f7] text-[#f1ecff] bg-[#a855f7]/[0.15]"
                  : "border-[#201f24] text-[#9a95a8] bg-[#0c0c0e] hover:text-[#f1ecff]")
              }
            >
              <Video size={14} /> Análise de Vídeo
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

          <div
            {...catScroll}
            className="mt-6 flex gap-2 flex-nowrap overflow-x-auto pb-1 cursor-grab select-none scrollbar-none"
          >
            <button
              onClick={() => setActiveCat("all")}
              style={{ "--accent": "#f1ecff" }}
              className={
                "inline-flex items-center gap-1.5 border rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors flex-shrink-0 " +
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
                className="inline-flex items-center gap-1.5 border rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors flex-shrink-0"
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
        {page === "fivemgen" && <FiveMSensitivityGenerator />}
        {page === "iaroutine" && <IARoutineGenerator />}
        {page === "iavideo" && <IAVideoAnalyzer />}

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