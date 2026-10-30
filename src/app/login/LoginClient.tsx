"use client";

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { 
  Mail, 
  Lock, 
  ArrowRight, 
  AlertCircle, 
  Eye, 
  EyeOff, 
  Loader2 
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { db, auth } from '@/lib/firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { cn } from '@/lib/utils';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const err = params.get('error');
      if (err) {
        setError(err);
      }
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      
      const normalizedEmail = email.trim().toLowerCase();

      // Routing logic
      if (normalizedEmail === 'founder@flyggo.in' || normalizedEmail === 'founder@flyggo.com') {
        router.push('/founder/dashboard');
      } else {
        try {
          const q = query(collection(db, 'team_members'), where("email", "==", normalizedEmail));
          const querySnapshot = await getDocs(q);
          
          if (!querySnapshot.empty) {
            const memberData = querySnapshot.docs[0].data();
            const role = (memberData.role || '').toLowerCase();
            const status = (memberData.status || 'active').toLowerCase();

            if (status === 'inactive' || status === 'suspended' || status === 'blocked') {
              await signOut(auth);
              setError('Account suspended. Kindly contact team.');
              return;
            }
            
            if (role === 'founder') {
              router.push('/founder/dashboard');
            } else if (role === 'telecaller') {
              router.push('/telecaller/dashboard');
            } else {
              router.push('/developer/dashboard');
            }
          } else {
            await signOut(auth);
            setError('kindly contact team');
          }
        } catch (dbError) {
          console.error("Error fetching user role:", dbError);
          await signOut(auth);
          setError('kindly contact team');
        }
      }
    } catch (err: any) {
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found' || err.code === 'auth/invalid-email') {
        setError('Credentials incorrect');
      } else if (err.code === 'auth/operation-not-allowed') {
        setError('Email/Password sign-in is not enabled in Firebase Console.');
      } else if (err.code === 'auth/too-many-requests' || err.code === 'auth/network-request-failed') {
        setError('Network error or too many attempts. Please try again.');
      } else {
        const errMsg = err.message || '';
        if (errMsg.toLowerCase().includes('credential') || errMsg.toLowerCase().includes('password') || errMsg.toLowerCase().includes('user') || errMsg.toLowerCase().includes('invalid')) {
          setError('Credentials incorrect');
        } else if (errMsg.toLowerCase().includes('database is closing') || errMsg.toLowerCase().includes('hidden')) {
          setError('kindly contact team');
        } else {
          setError(errMsg || 'Failed to sign in');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div 
      className="min-h-screen bg-[#070b14] text-white flex items-center justify-center p-4 sm:p-6 relative overflow-hidden select-none"
      style={{
        backgroundImage: `radial-gradient(ellipse at top right, rgba(124, 58, 237, 0.25), transparent 50%), radial-gradient(ellipse at bottom left, rgba(0, 180, 216, 0.2), transparent 50%), url('/login_bg.png')`,
        backgroundSize: 'cover',
        backgroundPosition: 'center'
      }}
    >
      {/* Ambient Radial Lights */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-10 right-10 w-[450px] h-[450px] bg-purple-600/15 blur-[120px] rounded-full" />
        <div className="absolute bottom-10 left-10 w-[450px] h-[450px] bg-sky-500/15 blur-[120px] rounded-full" />
      </div>

      {/* Main Container */}
      <motion.div 
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-[420px] relative z-10"
      >
        {/* Header Section */}
        <div className="mb-7">
          {/* Accent Pill Bar */}
          <div className="w-11 h-1 rounded-full bg-gradient-to-r from-purple-500 to-cyan-400 mb-4" />
          
          <h1 className="text-4xl font-extrabold tracking-tight text-white leading-none">
            Welcome
          </h1>
          <h1 className="text-4xl font-extrabold tracking-tight bg-gradient-to-r from-cyan-400 via-sky-400 to-purple-400 bg-clip-text text-transparent mt-1">
            Back
          </h1>

          <p className="text-sm text-slate-400 font-normal leading-relaxed mt-2.5">
            Sign in to access your account<br />and continue your journey.
          </p>
        </div>

        {/* Animated Error Banner */}
        <AnimatePresence>
          {error && (
            <motion.div 
              initial={{ opacity: 0, height: 0, marginBottom: 0 }}
              animate={{ opacity: 1, height: 'auto', marginBottom: 16 }}
              exit={{ opacity: 0, height: 0, marginBottom: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="p-3 bg-red-500/15 border border-red-500/30 rounded-2xl flex items-start gap-2.5 text-red-300 text-xs sm:text-sm font-medium">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                <span className="leading-tight">{error}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Glassmorphic Elevated Card */}
        <div className="rounded-[26px] p-6 sm:p-7 bg-slate-900/60 border border-white/[0.12] shadow-[0_30px_90px_-20px_rgba(0,0,0,0.85)] backdrop-blur-2xl">
          <form onSubmit={handleLogin} className="space-y-4">
            {/* Email Field */}
            <div className="relative group">
              <Mail className="w-5 h-5 text-slate-400 group-focus-within:text-cyan-400 transition-colors absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input 
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                placeholder="Email address"
                className="w-full bg-slate-800/60 hover:bg-slate-800/70 focus:bg-slate-800/80 border border-white/[0.12] focus:border-cyan-400/80 rounded-2xl py-3.5 pl-12 pr-4 text-[15px] font-medium text-white placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-cyan-400/15 transition-all"
              />
            </div>

            {/* Password Field */}
            <div className="relative group">
              <Lock className="w-5 h-5 text-slate-400 group-focus-within:text-cyan-400 transition-colors absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input 
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                placeholder="Password"
                className={cn(
                  "w-full bg-slate-800/60 hover:bg-slate-800/70 focus:bg-slate-800/80 border border-white/[0.12] focus:border-cyan-400/80 rounded-2xl py-3.5 pl-12 pr-11 text-[15px] font-medium text-white placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-cyan-400/15 transition-all",
                  !showPassword && "tracking-widest"
                )}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors focus:outline-none p-1"
                tabIndex={-1}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff className="w-5 h-5" />
                ) : (
                  <Eye className="w-5 h-5" />
                )}
              </button>
            </div>

            {/* Submit Action Button */}
            <div className="pt-3">
              <motion.button 
                type="submit"
                disabled={loading}
                whileHover={loading ? {} : { scale: 1.01 }}
                whileTap={loading ? {} : { scale: 0.99 }}
                className={cn(
                  "w-full py-3.5 px-4 rounded-2xl font-bold text-[15px] transition-all duration-200",
                  "bg-gradient-to-r from-[#00A8FF] via-[#2563EB] to-[#A855F7] hover:opacity-95 text-white shadow-[0_10px_30px_-5px_rgba(37,99,235,0.5)]",
                  "disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center space-x-2 group"
                )}
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Verifying session...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </>
                )}
              </motion.button>
            </div>
          </form>
        </div>
      </motion.div>
    </div>
  );
}
