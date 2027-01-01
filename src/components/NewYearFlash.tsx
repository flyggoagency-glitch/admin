"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { Sparkles, ArrowRight, MousePointerClick } from 'lucide-react';

/**
 * New Year 2027 flash screen.
 * Shown only on 2 January 2027 (local time), once per signed-in user,
 * on the first portal page they open after signing in.
 * Preview any day by adding ?newyear=preview to any URL (e.g. /login?newyear=preview).
 */

const SHOW_YEAR = 2027;
const SHOW_MONTH = 0; // January
const SHOW_DAY = 2;

const PORTAL_PREFIXES = ['/founder', '/developer', '/telecaller'];
const COLORS = ['#fbbf24', '#f472b6', '#a78bfa', '#38bdf8', '#34d399', '#fb7185', '#fde68a'];

const WISHES = [
  'New projects, bigger launches.',
  'Happy clients, proud deliveries.',
  'Good health and great energy.',
  'Learning, growing, winning together.',
  'More smiles, fewer bugs.',
  'A year the whole team will be proud of.',
];

function isShowDay(d = new Date()) {
  return d.getFullYear() === SHOW_YEAR && d.getMonth() === SHOW_MONTH && d.getDate() === SHOW_DAY;
}

function seenKey(user: User) {
  return `flyggo_newyear_2027_seen_${user.uid}`;
}

/* ------------------------------------------------------------------ fireworks engine */

type Particle = {
  x: number; y: number; vx: number; vy: number;
  life: number; maxLife: number; color: string; size: number; trail: boolean;
};
type Rocket = { x: number; y: number; vx: number; vy: number; tx: number; ty: number; color: string };

function useFireworks(canvasRef: React.RefObject<HTMLCanvasElement | null>, active: boolean) {
  const rockets = useRef<Rocket[]>([]);
  const particles = useRef<Particle[]>([]);
  const reduced = useRef(false);

  const explode = useCallback((x: number, y: number, color?: string, big = false) => {
    const base = color || COLORS[Math.floor(Math.random() * COLORS.length)];
    const count = reduced.current ? 30 : big ? 140 : 90;
    const speed = big ? 7 : 5.2;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.2;
      const v = speed * (0.35 + Math.random() * 0.75);
      const c = Math.random() < 0.18 ? '#ffffff' : Math.random() < 0.3 ? COLORS[Math.floor(Math.random() * COLORS.length)] : base;
      particles.current.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        life: 0,
        maxLife: 55 + Math.random() * 45,
        color: c,
        size: 1.4 + Math.random() * 1.8,
        trail: Math.random() < 0.5,
      });
    }
  }, []);

  const launch = useCallback((tx: number, ty: number, color?: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const h = canvas.clientHeight;
    const startX = tx + (Math.random() - 0.5) * 160;
    const frames = 48 + Math.random() * 14;
    rockets.current.push({
      x: startX,
      y: h + 10,
      vx: (tx - startX) / frames,
      vy: (ty - (h + 10)) / frames,
      tx, ty,
      color: color || COLORS[Math.floor(Math.random() * COLORS.length)],
    });
  }, [canvasRef]);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    reduced.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let raf = 0;
    let frame = 0;
    const tick = () => {
      frame++;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;

      // fade previous frame for trails
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';

      // ambient auto-launch
      const every = reduced.current ? 90 : 38;
      if (frame % every === 0) {
        launch(w * (0.12 + Math.random() * 0.76), h * (0.12 + Math.random() * 0.35));
      }

      rockets.current = rockets.current.filter(r => {
        r.x += r.vx;
        r.y += r.vy;
        ctx.beginPath();
        ctx.fillStyle = r.color;
        ctx.arc(r.x, r.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 1.2;
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x - r.vx * 4, r.y - r.vy * 4);
        ctx.stroke();
        if (r.y <= r.ty) {
          explode(r.x, r.y, r.color);
          return false;
        }
        return true;
      });

      particles.current = particles.current.filter(p => {
        p.life++;
        p.vx *= 0.975;
        p.vy = p.vy * 0.975 + 0.06;
        p.x += p.vx;
        p.y += p.vy;
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.fillStyle = p.color;
        ctx.arc(p.x, p.y, p.size * (0.6 + alpha * 0.6), 0, Math.PI * 2);
        ctx.fill();
        if (p.trail && alpha > 0.3) {
          ctx.globalAlpha = alpha * 0.4;
          ctx.beginPath();
          ctx.arc(p.x - p.vx * 2, p.y - p.vy * 2, p.size * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        return p.life < p.maxLife;
      });

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    // opening salvo
    const t = setTimeout(() => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      [0.2, 0.5, 0.8].forEach((fx, i) => setTimeout(() => launch(w * fx, h * 0.25), i * 220));
    }, 900);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
      window.removeEventListener('resize', resize);
      rockets.current = [];
      particles.current = [];
    };
  }, [active, canvasRef, explode, launch]);

  return { launch, explode };
}

/* ------------------------------------------------------------------ sound (tiny, synthesized) */

function usePop() {
  const ctxRef = useRef<AudioContext | null>(null);
  return useCallback(() => {
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!ctxRef.current) ctxRef.current = new AC();
      const ctx = ctxRef.current;
      const now = ctx.currentTime;
      const len = 0.35;
      const buffer = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900 + Math.random() * 700;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + len);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(now);
    } catch {
      /* audio not available — ignore */
    }
  }, []);
}

/* ------------------------------------------------------------------ component */

export function NewYearFlash() {
  const pathname = usePathname() || '';
  const [user, setUser] = useState<User | null>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [wishIndex, setWishIndex] = useState(0);
  const [bursts, setBursts] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dismissed = useRef(false);
  const { launch, explode } = useFireworks(canvasRef, open);
  const pop = usePop();

  const isPortal = PORTAL_PREFIXES.some(p => pathname.startsWith(p));

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  // decide whether to show
  useEffect(() => {
    if (open || dismissed.current) return;
    const preview = new URLSearchParams(window.location.search).get('newyear') === 'preview';
    if (preview) { setOpen(true); return; }
    if (!user || !isPortal) return;
    if (!isShowDay()) return;
    if (localStorage.getItem(seenKey(user))) return;
    setOpen(true);
  }, [user, isPortal, open]);

  // resolve a friendly first name
  useEffect(() => {
    if (!open || !user) return;
    const fallback = (user.displayName || user.email?.split('@')[0] || 'there');
    setName(fallback.charAt(0).toUpperCase() + fallback.slice(1));
    (async () => {
      try {
        if (user.email) {
          const snap = await getDocs(query(collection(db, 'team_members'), where('email', '==', user.email)));
          const n = !snap.empty ? snap.docs[0].data().name : '';
          if (n) { setName(String(n).split(' ')[0]); return; }
        }
        const u = await getDoc(doc(db, 'users', user.uid));
        const n = u.exists() ? u.data().name : '';
        if (n) setName(String(n).split(' ')[0]);
      } catch { /* keep fallback */ }
    })();
  }, [open, user]);

  // rotate wishes
  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => setWishIndex(i => (i + 1) % WISHES.length), 2600);
    return () => clearInterval(t);
  }, [open]);

  // lock page scroll while open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  const handleSkyClick = (e: React.MouseEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    launch(e.clientX - rect.left, e.clientY - rect.top);
    setTimeout(pop, 800);
    setBursts(b => b + 1);
  };

  const close = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      explode(w / 2, h * 0.45, '#fbbf24', true);
      pop();
    }
    dismissed.current = true;
    if (user) localStorage.setItem(seenKey(user), String(Date.now()));
    setTimeout(() => setOpen(false), 650);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="newyear"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.04 }}
          transition={{ duration: 0.6 }}
          className="fixed inset-0 z-[100001] overflow-hidden select-none"
          role="dialog"
          aria-modal="true"
          aria-label="Happy New Year 2027"
        >
          {/* night sky */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_120%,#3b1d6e_0%,#160b33_38%,#05040f_75%)]" />
          <div className="absolute inset-0 opacity-70 [background-image:radial-gradient(1px_1px_at_20%_30%,#fff,transparent),radial-gradient(1px_1px_at_70%_20%,#fff,transparent),radial-gradient(1.5px_1.5px_at_40%_70%,#fff,transparent),radial-gradient(1px_1px_at_85%_60%,#fff,transparent),radial-gradient(1px_1px_at_10%_80%,#fff,transparent),radial-gradient(1.2px_1.2px_at_55%_45%,#fff,transparent),radial-gradient(1px_1px_at_30%_10%,#fff,transparent),radial-gradient(1px_1px_at_92%_12%,#fff,transparent)] animate-pulse" />

          {/* fireworks canvas + click target */}
          <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
          <div className="absolute inset-0 cursor-crosshair" onClick={handleSkyClick} />

          {/* content */}
          <div className="relative h-full flex flex-col items-center justify-center text-center px-6 pointer-events-none">
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.6 }}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold uppercase tracking-[0.35em] text-amber-200/90"
            >
              <Sparkles className="w-4 h-4" />
              Team Flyggo wishes you
              <Sparkles className="w-4 h-4" />
            </motion.p>

            <motion.h2
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6, duration: 0.7 }}
              className="mt-5 text-3xl sm:text-5xl font-bold text-white tracking-tight"
            >
              Happy New Year{name ? `, ${name}` : ''}!
            </motion.h2>

            {/* 2026 -> 2027 roll */}
            <div className="relative mt-6 flex items-end justify-center font-black leading-none text-[96px] sm:text-[168px] tracking-tighter">
              <motion.div
                aria-hidden="true"
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 1.2, duration: 1.2 }}
                className="absolute -inset-x-16 -inset-y-6 -z-10 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(251,191,36,0.28),rgba(167,139,250,0.18)_45%,transparent_72%)] blur-2xl"
              />
              {['2', '0', '2'].map((d, i) => (
                <motion.span
                  key={i}
                  initial={{ opacity: 0, y: 60, rotateX: -90 }}
                  animate={{ opacity: 1, y: 0, rotateX: 0 }}
                  transition={{ delay: 0.9 + i * 0.12, type: 'spring', stiffness: 120, damping: 14 }}
                  className="bg-gradient-to-b from-amber-100 via-amber-300 to-orange-500 bg-clip-text text-transparent"
                >
                  {d}
                </motion.span>
              ))}
              <span className="relative inline-block h-[1em] overflow-hidden">
                <motion.span
                  className="flex flex-col"
                  initial={{ y: '0em', opacity: 0 }}
                  animate={{ y: '-1em', opacity: 1 }}
                  transition={{ opacity: { delay: 1.3, duration: 0.3 }, y: { delay: 2.1, type: 'spring', stiffness: 90, damping: 11 } }}
                >
                  <span className="h-[1em] text-white/40">6</span>
                  <span className="h-[1em] bg-gradient-to-b from-fuchsia-200 via-violet-300 to-sky-400 bg-clip-text text-transparent">7</span>
                </motion.span>
              </span>
            </div>

            {/* rotating wish */}
            <div className="mt-6 h-8 sm:h-9 relative w-full max-w-xl">
              <AnimatePresence mode="wait">
                <motion.p
                  key={wishIndex}
                  initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -10, filter: 'blur(4px)' }}
                  transition={{ duration: 0.45 }}
                  className="absolute inset-0 text-lg sm:text-2xl font-medium text-white/85"
                >
                  {WISHES[wishIndex]}
                </motion.p>
              </AnimatePresence>
            </div>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 2.6 }}
              className="mt-4 max-w-lg text-sm sm:text-base text-white/55"
            >
              Thank you for everything you built with us in 2026. Let&apos;s make 2027 our best year yet.
            </motion.p>

            <motion.button
              type="button"
              onClick={close}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 3 }}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.97 }}
              className="pointer-events-auto mt-9 inline-flex items-center gap-2 h-12 px-7 rounded-full bg-gradient-to-r from-amber-300 via-orange-400 to-pink-500 text-[#1a0b2e] font-bold shadow-[0_10px_40px_-8px_rgba(251,146,60,0.7)]"
            >
              Let&apos;s make 2027 count
              <ArrowRight className="w-4 h-4" />
            </motion.button>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 3.4 }}
              className="mt-6 inline-flex items-center gap-2 text-xs text-white/45"
            >
              <MousePointerClick className="w-3.5 h-3.5" />
              {bursts === 0
                ? 'Click anywhere in the sky to launch your own fireworks'
                : `${bursts} firework${bursts === 1 ? '' : 's'} launched — keep going!`}
            </motion.p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default NewYearFlash;
