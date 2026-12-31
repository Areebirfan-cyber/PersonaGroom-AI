import React, { useState, useEffect } from 'react';
import {
  X,
  LogIn,
  LogOut,
  User as UserIcon,
  Check,
  ShieldCheck,
  Database,
  Mail,
  Lock,
  UserPlus,
  ArrowRight,
  ArrowLeft,
  Fingerprint,
  KeyRound,
  Eye,
  EyeOff,
  Clock,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandMonogram } from './BrandMonogram';
import { sanitizeInput } from '../lib/security';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  isCompulsory?: boolean;
  initialTab?: 'signin' | 'signup' | 'guest';
  contextNotice?: string | null;
}

export const AuthModal: React.FC<Props> = ({
  isOpen,
  onClose,
  isCompulsory = false,
  initialTab = 'signin',
  contextNotice = null,
}) => {
  const {
    user,
    currentUser,
    isAuthenticated,
    supabaseConfigured,
    isPasswordRecovery,
    getLockoutStateForEmail,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordResetEmail,
    updateRecoveredPassword,
    cancelPasswordRecovery,
    signInAsGuest,
    signOut,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<'signin' | 'signup' | 'guest'>(initialTab);
  const [modalView, setModalView] = useState<'auth' | 'reset'>('auth');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [guestName, setGuestName] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lockoutRemainingSec, setLockoutRemainingSec] = useState(0);

  // Supabase Gmail Forgot Password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetSentToEmail, setResetSentToEmail] = useState<string | null>(null);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);

  // Supabase PASSWORD_RECOVERY "Set New Password" state
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoveryConfirmPassword, setRecoveryConfirmPassword] = useState('');
  const [showRecoveryPassword, setShowRecoveryPassword] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setModalView('auth');
      setErrorMsg(null);
      setSuccessMsg(null);
      setResetSentToEmail(null);
      setResendCooldownSec(0);
    }
  }, [isOpen, initialTab]);

  // Live 15-second cooldown countdown watcher for Sign-In email brute-force guard
  useEffect(() => {
    if (!isOpen || modalView !== 'auth' || activeTab !== 'signin' || isPasswordRecovery) {
      setLockoutRemainingSec(0);
      return;
    }

    const syncLockout = () => {
      const cleanEmail = sanitizeInput(email, 254).toLowerCase();
      if (!cleanEmail) {
        setLockoutRemainingSec(0);
        return;
      }
      const state = getLockoutStateForEmail(cleanEmail);
      setLockoutRemainingSec(state.isLockedOut ? state.remainingSeconds : 0);
    };

    syncLockout();
    const timer = window.setInterval(syncLockout, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, modalView, activeTab, email, isPasswordRecovery, getLockoutStateForEmail]);

  // 30-second resend cooldown timer for Supabase password reset emails
  useEffect(() => {
    if (!isOpen || modalView !== 'reset' || resendCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldownSec((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, modalView, resendCooldownSec]);

  useEffect(() => {
    if (!isOpen || (isCompulsory && !isAuthenticated) || isPasswordRecovery) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isCompulsory, isAuthenticated, isPasswordRecovery, onClose]);

  if (!isOpen && !isPasswordRecovery && (!isCompulsory || isAuthenticated)) return null;

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to start Google Sign In.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = sanitizeInput(email, 254).toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMsg('Please enter both email and password.');
      return;
    }
    if (lockoutRemainingSec > 0) {
      setErrorMsg(
        `Too many incorrect attempts. Please wait ${lockoutRemainingSec}s before trying again.`
      );
      return;
    }
    setIsSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await signInWithEmail(cleanEmail, password);
      setPassword('');
      onClose();
    } catch (err: any) {
      const updatedLockout = getLockoutStateForEmail(cleanEmail);
      setLockoutRemainingSec(updatedLockout.isLockedOut ? updatedLockout.remainingSeconds : 0);
      setErrorMsg(err?.message || 'Unable to sign in. Please check your email and password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEmailSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = sanitizeInput(email, 254).toLowerCase();
    const cleanName = sanitizeInput(displayName, 80);
    if (!cleanEmail || !password) {
      setErrorMsg('Please enter both email and password.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters.');
      return;
    }
    setIsSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await signUpWithEmail(cleanEmail, password, cleanName);
      setPassword('');
      if (res.requiresEmailConfirmation) {
        setActiveTab('signin');
        setSuccessMsg(
          `Account created! Check ${res.email} for your confirmation link, then Sign In.`
        );
      } else {
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Registration failed. Please check your details.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const openResetPasswordView = () => {
    setResetEmail(sanitizeInput(email, 254));
    setResetSentToEmail(null);
    setResendCooldownSec(0);
    setErrorMsg(null);
    setSuccessMsg(null);
    setModalView('reset');
  };

  const handleSendResetEmail = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanEmail = sanitizeInput(resetEmail, 254).toLowerCase();
    if (!cleanEmail) {
      setErrorMsg('Please enter your registered email address.');
      return;
    }
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await sendPasswordResetEmail(cleanEmail);
      setResetEmail(cleanEmail);
      setResetSentToEmail(cleanEmail);
      setResendCooldownSec(30);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to send password reset email.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoveryPassword || recoveryPassword.length < 8) {
      setErrorMsg('New password must be at least 8 characters.');
      return;
    }
    if (recoveryPassword !== recoveryConfirmPassword) {
      setErrorMsg('Passwords do not match. Please re-enter the same password.');
      return;
    }
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await updateRecoveredPassword(recoveryPassword);
      setRecoveryPassword('');
      setRecoveryConfirmPassword('');
      setModalView('auth');
      setActiveTab('signin');
      setSuccessMsg('Password updated! You are signed in with your new password.');
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to update password. Please request a new reset link.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGuestSignIn = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    signInAsGuest(sanitizeInput(guestName, 60) || 'Guest Stylist');
    onClose();
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      onClose();
    } catch {
      // ignore sign out failure
    }
  };

  const canDismiss = (!isCompulsory || isAuthenticated) && !isPasswordRecovery;

  const googleLogoSvg = (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      />
    </svg>
  );

  return (
    <div
      className="atelier-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
      onClick={() => {
        if (canDismiss) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass-card atelier-modal-enter relative flex w-full max-w-md flex-col rounded-[28px] border border-border text-popover-foreground shadow-2xl overflow-hidden"
      >
        {/* Subtle Theme Brand Top Line */}
        <div className="h-1 w-full bg-gradient-brand" />

        {/* Modal Header */}
        <div className="atelier-modal-header flex items-center justify-between gap-2 px-5 sm:px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandMonogram
              className="w-12 h-12 shrink-0 flex items-center justify-center"
              svgClassName="w-12 h-12 drop-shadow-sm"
            />
            <div className="flex flex-col justify-center min-w-0 gap-0.5">
              <h3
                id="auth-modal-title"
                className="font-display text-[18px] sm:text-[19px] font-bold tracking-tight leading-tight whitespace-nowrap text-foreground"
              >
                Persona<span className="bg-gradient-brand bg-clip-text text-transparent">Groom</span>{' '}
                <span className="text-primary font-semibold">AI</span>
              </h3>
              <p className="text-sm text-muted-foreground truncate">
                Pakistani Fashion Intelligence &amp; Cloud Studio
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isAuthenticated && !isPasswordRecovery && (
              <button
                type="button"
                onClick={onClose}
                className="liquid-glass-pill inline-flex items-center gap-1 rounded-full border border-border/80 px-3 py-1.5 text-sm font-semibold text-foreground hover:border-primary/50 transition cursor-pointer"
              >
                <ArrowLeft size={13} />
                <span>Back to Home</span>
              </button>
            )}
            {canDismiss && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close authentication modal"
                className="rounded-xl p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground transition cursor-pointer"
              >
                <X size={18} />
              </button>
            )}
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-5 max-h-[82dvh] overflow-y-auto">
          {isPasswordRecovery ? (
            /* Supabase PASSWORD_RECOVERY "Set New Password" Card */
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/35 bg-primary/10 text-primary">
                    <KeyRound size={17} />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-foreground truncate">Set New Password</h4>
                    <p className="text-sm text-muted-foreground truncate">
                      {currentUser?.email
                        ? `Verified link for ${currentUser.email}`
                        : 'Create a new password for your account'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    cancelPasswordRecovery();
                    setErrorMsg(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-border bg-secondary/60 px-2.5 py-1.5 text-sm font-semibold text-foreground hover:border-primary/50 transition cursor-pointer shrink-0"
                >
                  <X size={12} />
                  <span>Cancel</span>
                </button>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-foreground/25 bg-foreground/[0.06] p-3 text-sm text-foreground leading-relaxed">
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleRecoverySubmit} className="space-y-3.5">
                <div className="space-y-1">
                  <label className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                    <Lock size={12} className="text-primary" /> New Password (min 8 chars)
                  </label>
                  <div className="relative">
                    <input
                      type={showRecoveryPassword ? 'text' : 'password'}
                      value={recoveryPassword}
                      onChange={(e) => setRecoveryPassword(e.target.value)}
                      placeholder="Enter new password (8+ characters)"
                      required
                      minLength={8}
                      className="w-full rounded-xl border border-border bg-input px-3.5 py-2.5 pr-9 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRecoveryPassword((v) => !v)}
                      aria-label={showRecoveryPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {showRecoveryPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                    <ShieldCheck size={12} className="text-primary" /> Confirm New Password
                  </label>
                  <input
                    type={showRecoveryPassword ? 'text' : 'password'}
                    value={recoveryConfirmPassword}
                    onChange={(e) => setRecoveryConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    required
                    minLength={8}
                    className="w-full rounded-xl border border-border bg-input px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="atelier-cta-sheen w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-brand py-2.5 text-sm font-bold text-primary-foreground shadow-lg hover:opacity-95 transition cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck size={14} />
                  <span>{isSubmitting ? 'Updating Password...' : 'Update Password'}</span>
                </button>
              </form>
            </div>
          ) : isAuthenticated ? (
            /* Authenticated Profile View */
            <div className="space-y-4">
              <div className="liquid-glass-subcard flex items-center gap-3.5 rounded-2xl border border-border/80 p-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary text-primary border border-border">
                  <UserIcon size={24} />
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="font-bold text-sm text-foreground truncate">
                    {currentUser?.displayName || 'Fashion Stylist'}
                  </h4>
                  <p className="text-sm text-muted-foreground truncate">{currentUser?.email}</p>
                  <span className="inline-flex items-center gap-1.5 text-sm text-primary font-semibold mt-1">
                    <Check size={12} />
                    {user ? 'Supabase Cloud Account Active' : 'Guest Mode Active'}
                  </span>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-secondary/40 p-3.5 space-y-2 text-sm text-foreground">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={14} className="text-primary shrink-0" />
                  <span>
                    {user
                      ? 'Supabase cloud authentication & encrypted session active'
                      : 'Instant Guest session with sanitized inputs'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Database size={14} className="text-primary shrink-0" />
                  <span>3D Look View looks, Lookbook &amp; Darzi slips auto-saved</span>
                </div>
                <div className="flex items-center gap-2">
                  <Fingerprint size={14} className="text-primary shrink-0" />
                  <span>AI Stylist ratings memory &amp; learning profile active</span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="atelier-cta-sheen flex-1 rounded-xl bg-gradient-brand py-2.5 text-sm font-bold text-primary-foreground shadow-lg hover:opacity-95 transition cursor-pointer"
                >
                  Return to Studio
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="liquid-glass-pill flex items-center justify-center gap-1.5 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-foreground hover:border-primary/50 hover:text-primary transition cursor-pointer"
                >
                  <LogOut size={14} />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : modalView === 'reset' ? (
            /* Real Gmail Password Reset via Supabase resetPasswordForEmail */
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary text-primary">
                    <KeyRound size={17} />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-foreground truncate">Reset Password</h4>
                    <p className="text-sm text-muted-foreground truncate">
                      Receive a real reset link in your Gmail inbox
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setModalView('auth');
                    setResetSentToEmail(null);
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-border bg-secondary/60 px-2.5 py-1.5 text-sm font-semibold text-foreground hover:border-primary/50 transition cursor-pointer shrink-0"
                >
                  <ArrowLeft size={12} />
                  <span>Back to Sign In</span>
                </button>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-foreground/25 bg-foreground/[0.06] p-3 text-sm text-foreground leading-relaxed">
                  {errorMsg}
                </div>
              )}

              {resetSentToEmail ? (
                <div className="space-y-3.5">
                  <div className="liquid-glass-subcard rounded-2xl border border-primary/35 bg-primary/10 p-4 text-sm text-primary leading-relaxed space-y-2">
                    <div className="flex items-center gap-2 font-bold">
                      <Check size={15} className="shrink-0" />
                      <span>Reset Email Dispatched</span>
                    </div>
                    <p className="text-foreground/90">
                      We sent a secure password reset link to <strong>{resetSentToEmail}</strong>.
                      Open your Gmail inbox and click the link to set your new password here.
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 text-sm">
                    <button
                      type="button"
                      disabled={resendCooldownSec > 0 || isSubmitting}
                      onClick={() => handleSendResetEmail()}
                      className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline disabled:text-muted-foreground disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
                    >
                      <RefreshCw size={12} />
                      <span>
                        {resendCooldownSec > 0
                          ? `Resend Link (${resendCooldownSec}s)`
                          : 'Resend Reset Email'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setResetSentToEmail(null);
                        setErrorMsg(null);
                      }}
                      className="font-medium text-muted-foreground hover:text-foreground transition cursor-pointer"
                    >
                      Use Different Email
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSendResetEmail} className="space-y-3.5">
                  <div className="space-y-1">
                    <label className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                      <Mail size={12} className="text-primary" /> Registered Email Address
                    </label>
                    <input
                      type="email"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="you@gmail.com"
                      required
                      maxLength={254}
                      className="w-full rounded-xl border border-border bg-input px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="atelier-cta-sheen w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-brand py-2.5 text-sm font-bold text-primary-foreground shadow-lg hover:opacity-95 transition cursor-pointer disabled:opacity-50"
                  >
                    <Mail size={14} />
                    <span>{isSubmitting ? 'Sending Reset Email...' : 'Send Reset Email'}</span>
                  </button>
                </form>
              )}
            </div>
          ) : (
            /* Unauthenticated Auth Tabs (Sign In, Register, Guest Mode) */
            <div className="space-y-4">
              {contextNotice && (
                <div className="rounded-xl border border-primary/30 bg-primary/10 px-3.5 py-2.5 text-sm text-foreground leading-relaxed">
                  {contextNotice}
                </div>
              )}

              {/* Tab Selector */}
              <div className="liquid-glass-subcard grid grid-cols-3 rounded-xl border border-border/80 p-1 text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('signin');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className={`rounded-lg py-1.5 font-semibold transition cursor-pointer ${
                    activeTab === 'signin'
                      ? 'bg-gradient-brand text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('signup');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className={`rounded-lg py-1.5 font-semibold transition cursor-pointer ${
                    activeTab === 'signup'
                      ? 'bg-gradient-brand text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Register
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('guest');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className={`rounded-lg py-1.5 font-semibold transition cursor-pointer ${
                    activeTab === 'guest'
                      ? 'bg-gradient-brand text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Guest Mode
                </button>
              </div>

              {!supabaseConfigured && activeTab !== 'guest' && (
                <div className="liquid-glass-subcard rounded-xl border border-border/80 p-3 text-sm text-foreground/90 leading-relaxed flex items-start gap-2">
                  <AlertCircle size={14} className="shrink-0 mt-0.5 text-primary" />
                  <span>
                    Supabase keys are not added yet. Paste your URL &amp; Anon Key in{' '}
                    <code className="font-mono">src/lib/supabase.ts</code> to enable cloud login, or
                    switch to <strong>Guest Mode</strong> for instant access.
                  </span>
                </div>
              )}

              {successMsg && (
                <div className="liquid-glass-subcard rounded-xl border border-primary/35 bg-primary/10 p-3 text-sm text-foreground leading-relaxed flex items-center gap-2">
                  <Check size={14} className="shrink-0 text-primary" />
                  <span>{successMsg}</span>
                </div>
              )}

              {lockoutRemainingSec > 0 && activeTab === 'signin' && (
                <div className="liquid-glass-subcard rounded-xl border border-foreground/25 bg-foreground/[0.06] p-3 text-sm text-foreground leading-relaxed flex items-center gap-2">
                  <Clock size={14} className="shrink-0 text-primary" />
                  <span>
                    Too many incorrect attempts. Please wait{' '}
                    <strong>{lockoutRemainingSec}s</strong> before trying again.
                  </span>
                </div>
              )}

              {errorMsg && lockoutRemainingSec === 0 && (
                <div className="rounded-xl border border-foreground/25 bg-foreground/[0.06] p-3 text-sm text-foreground leading-relaxed">
                  {errorMsg}
                </div>
              )}

              {/* Continue with Google (Supabase OAuth) */}
              {activeTab !== 'guest' && (
                <>
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={isSubmitting}
                    className="w-full flex items-center justify-center gap-3 rounded-2xl border border-border bg-white py-3 px-4 text-sm font-bold text-slate-900 shadow-md hover:bg-slate-50 transition cursor-pointer disabled:opacity-50"
                  >
                    {googleLogoSvg}
                    <span>Continue with Google</span>
                  </button>

                  <div className="flex items-center gap-3 text-xs uppercase tracking-wider font-bold text-muted-foreground">
                    <span className="flex-1 border-t border-border/70" />
                    <span className="shrink-0">or with email</span>
                    <span className="flex-1 border-t border-border/70" />
                  </div>
                </>
              )}

              {/* Tab 1: Sign In Form */}
              {activeTab === 'signin' && (
                <form onSubmit={handleEmailSignIn} className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                      <Mail size={12} className="text-primary" /> Email Address
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@domain.com"
                      required
                      maxLength={254}
                      className="w-full rounded-xl border border-border bg-input px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                      <Lock size={12} className="text-primary" /> Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        required
                        minLength={6}
                        className="w-full rounded-xl border border-border bg-input px-3.5 py-2 pr-9 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                    <div className="flex justify-end pt-0.5">
                      <button
                        type="button"
                        onClick={openResetPasswordView}
                        className="text-sm font-semibold text-primary hover:underline cursor-pointer"
                      >
                        Forgot Password?
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || lockoutRemainingSec > 0}
                    className="atelier-cta-sheen w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-brand py-2.5 text-sm font-bold text-primary-foreground shadow-lg hover:opacity-95 transition cursor-pointer disabled:opacity-50 mt-1"
                  >
                    <LogIn size={14} />
                    <span>
                      {lockoutRemainingSec > 0
                        ? `Wait ${lockoutRemainingSec}s...`
                        : isSubmitting
                        ? 'Signing In...'
                        : 'Sign In to Workspace'}
                    </span>
                  </button>
                </form>
              )}

              {/* Tab 2: Register Form */}
              {activeTab === 'signup' && (
                <form onSubmit={handleEmailSignUp} className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                      <UserIcon size={12} className="text-primary" /> Your Name / Title
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Areeb Irfan"
                      maxLength={80}
                      className="w-full rounded-xl border border-border bg-input px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                      <Mail size={12} className="text-primary" /> Email Address
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@domain.com"
                      required
                      maxLength={254}
                      className="w-full rounded-xl border border-border bg-input px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                      <Lock size={12} className="text-primary" /> Password (8+ characters)
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Any 8+ characters"
                        required
                        minLength={8}
                        className="w-full rounded-xl border border-border bg-input px-3.5 py-2 pr-9 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="atelier-cta-sheen w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-brand py-2.5 text-sm font-bold text-primary-foreground shadow-lg hover:opacity-95 transition cursor-pointer disabled:opacity-50 mt-2"
                  >
                    <UserPlus size={14} />
                    <span>{isSubmitting ? 'Creating Account...' : 'Register Studio Account'}</span>
                  </button>
                </form>
              )}

              {/* Tab 3: 1-Click Guest Mode */}
              {activeTab === 'guest' && (
                <div className="space-y-3.5">
                  <div className="liquid-glass-subcard rounded-2xl border border-primary/30 bg-primary/10 p-3.5 text-sm text-foreground leading-relaxed space-y-1.5">
                    <div className="flex items-center gap-1.5 font-bold text-primary">
                      <ShieldCheck size={14} />
                      <span>1-Click Instant Access</span>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Guest mode unlocks all studio features immediately without requiring email or
                      password. Your 3D looks, ratings, and chat history stay saved in local browser
                      storage.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <label className="text-sm font-semibold text-foreground">
                      Stylist Alias (Optional)
                    </label>
                    <input
                      type="text"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="e.g. Guest Connoisseur"
                      maxLength={60}
                      className="w-full rounded-xl border border-border bg-input px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleGuestSignIn}
                    className="atelier-cta-sheen w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-brand py-3 text-sm font-bold text-primary-foreground shadow-xl hover:opacity-95 transition cursor-pointer"
                  >
                    <span>Continue as Guest Stylist</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              )}

              {/* Bottom Back to Home button */}
              {canDismiss && (
                <div className="pt-2 border-t border-border text-center">
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary transition cursor-pointer py-1"
                  >
                    <ArrowLeft size={13} />
                    <span>Back to Home Landing Page</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
