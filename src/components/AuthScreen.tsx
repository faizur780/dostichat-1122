import { useEffect, useRef, useState } from 'react';
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  type ConfirmationResult,
} from 'firebase/auth';
import {
  ArrowRight,
  Check,
  Loader2,
  Lock,
  MessageSquare,
  Phone,
  RotateCcw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { isValidPhoneKey, normalizePhoneKey } from '../lib/validation';
import {
  DOOSTCHAT_FRIEND_PORTRAITS,
  DOOSTCHAT_FRIENDS_GROUP,
  DoostChatLogo,
} from './DoostChatLogo';

const COUNTRY_CODES = [
  { code: '+92', label: 'PK +92' },
  { code: '+91', label: 'IN +91' },
  { code: '+1', label: 'US +1' },
  { code: '+44', label: 'UK +44' },
  { code: '+971', label: 'AE +971' },
  { code: '+966', label: 'SA +966' },
  { code: '+880', label: 'BD +880' },
  { code: '+60', label: 'MY +60' },
  { code: '+49', label: 'DE +49' },
  { code: '+90', label: 'TR +90' },
];

const BOB_CLASSES = [
  'animate-dc-bob-1',
  'animate-dc-bob-2',
  'animate-dc-bob-3',
  'animate-dc-bob-4',
];

type AuthStep = 'number' | 'otp';

export function AuthScreen() {
  const [step, setStep] = useState<AuthStep>('number');
  const [countryCode, setCountryCode] = useState('+92');
  const [localNumber, setLocalNumber] = useState('');
  const [fullE164, setFullE164] = useState('');

  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [resendTimer, setResendTimer] = useState(0);

  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState('');
  const [setupHint, setSetupHint] = useState(false);
  const [info, setInfo] = useState('');

  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaHostRef = useRef<HTMLDivElement | null>(null);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    return () => {
      try {
        recaptchaRef.current?.clear();
      } catch {
        // Ignore cleanup errors
      }
      recaptchaRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const id = window.setInterval(() => {
      setResendTimer((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendTimer]);

  useEffect(() => {
    if (step === 'otp') {
      window.setTimeout(() => otpRefs.current[0]?.focus(), 80);
    }
  }, [step]);

  const resetRecaptcha = () => {
    try {
      recaptchaRef.current?.clear();
    } catch {
      // Ignore
    }
    recaptchaRef.current = null;
    if (recaptchaHostRef.current) {
      recaptchaHostRef.current.innerHTML = '';
    }
  };

  const getOrCreateRecaptcha = () => {
    resetRecaptcha();
    const container = document.createElement('div');
    container.id = `dostichat-rc-${Date.now()}`;
    recaptchaHostRef.current?.appendChild(container);
    const verifier = new RecaptchaVerifier(auth, container, {
      size: 'invisible',
    });
    recaptchaRef.current = verifier;
    return verifier;
  };

  const buildE164 = () => {
    const cleanLocal = localNumber.replace(/\D/g, '').replace(/^0+/, '');
    const codeDigits = countryCode.replace(/\D/g, '');
    const combined = `${codeDigits}${cleanLocal}`;
    return {
      key: normalizePhoneKey(combined),
      e164: `+${combined}`,
    };
  };

  const sendOtpCode = async (targetE164: string) => {
    setBusy(true);
    setError('');
    setSetupHint(false);
    setInfo('');

    try {
      const verifier = getOrCreateRecaptcha();
      const result = await signInWithPhoneNumber(auth, targetE164, verifier);
      setConfirmation(result);
      setFullE164(targetE164);
      setOtpDigits(['', '', '', '', '', '']);
      setStep('otp');
      setResendTimer(30);
      setInfo(`SMS verification code sent to ${targetE164}.`);
    } catch (err) {
      resetRecaptcha();
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/operation-not-allowed' ||
        code === 'auth/invalid-app-credential' ||
        code === 'auth/captcha-check-failed' ||
        code === 'auth/unauthorized-domain'
      ) {
        setSetupHint(true);
        setError(
          code === 'auth/unauthorized-domain'
            ? 'This app domain is not authorized yet in Firebase Authentication settings.'
            : 'Phone SMS OTP provider is not enabled yet in your Firebase project.',
        );
      } else if (code === 'auth/invalid-phone-number') {
        setError('Please enter a valid mobile number without extra symbols.');
      } else if (code === 'auth/too-many-requests') {
        setError('Too many SMS attempts. Please wait a few minutes and try again.');
      } else if (code === 'auth/quota-exceeded') {
        setError('Firebase SMS daily quota reached for today. Try again tomorrow or use a test phone number.');
      } else {
        setError(err instanceof Error ? err.message : 'Could not send SMS OTP.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { key, e164 } = buildE164();
    if (!isValidPhoneKey(key) || localNumber.replace(/\D/g, '').length < 6) {
      setError('Enter your complete mobile number (e.g. 300 1234567).');
      return;
    }
    await sendOtpCode(e164);
  };

  const verifyOtpString = async (codeStr: string) => {
    if (!confirmation) return;
    if (codeStr.length !== 6) {
      setError('Enter all 6 digits of your SMS code.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await confirmation.confirm(codeStr);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/code-expired') {
        setError('This OTP code expired. Tap "Resend OTP" for a new SMS code.');
      } else {
        setError('Incorrect 6-digit OTP code. Please check your SMS and try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleOtpDigitChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      pasted.forEach((ch, idx) => {
        next[idx] = ch;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(pasted.length, 5);
      otpRefs.current[focusIdx]?.focus();
      if (pasted.length === 6) {
        void verifyOtpString(next.join(''));
      }
      return;
    }

    const next = [...otpDigits];
    next[index] = cleaned;
    setOtpDigits(next);
    if (cleaned && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
    const joined = next.join('');
    if (cleaned && index === 5 && joined.length === 6) {
      void verifyOtpString(joined);
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await verifyOtpString(otpDigits.join(''));
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setSetupHint(false);
    setInfo('');
    setGoogleBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (msg.includes('popup-closed-by-user')) {
        setError('Sign-in popup closed. Try again to continue.');
      } else {
        setError(msg);
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const currentDomain =
    typeof window !== 'undefined' ? window.location.hostname : '';

  return (
    <div className="relative min-h-screen w-full overflow-hidden flex items-center justify-center p-4 sm:p-6 md:p-10 bg-[#061A17]">
      {/* Blurred Atmospheric Photo Backdrop */}
      <img
        src={DOOSTCHAT_FRIENDS_GROUP}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none select-none fixed inset-0 w-full h-full object-cover scale-110 blur-[26px] opacity-45"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-br from-[#06211D]/88 via-[#071B1E]/78 to-[#0B2822]/90"
      />

      {/* Animated Ambient Glow Orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-24 -left-24 w-[420px] h-[420px] rounded-full bg-[#13A88A]/35 blur-[110px] animate-dc-float-a"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-28 -right-20 w-[460px] h-[460px] rounded-full bg-[#0E7F78]/35 blur-[120px] animate-dc-float-b"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-1/3 left-1/2 -translate-x-1/2 w-[320px] h-[320px] rounded-full bg-[#D99B52]/20 blur-[110px] animate-dc-float-c"
      />

      {/* Frosted Glassmorphism Main Shell */}
      <div className="animate-dc-glass-enter relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-[30px] overflow-hidden border border-white/20 bg-white/[0.08] backdrop-blur-2xl shadow-[0_30px_90px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.28)] items-stretch">
        {/* Left Glass Visual Showcase Panel */}
        <div className="hidden lg:flex lg:col-span-6 relative flex-col justify-between p-10 overflow-hidden border-r border-white/15">
          {/* Crisp friends group image inside subtle rounded glass frame */}
          <img
            src={DOOSTCHAT_FRIENDS_GROUP}
            alt="Smiling friends connected on DostiChat"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-85 transition-transform duration-700"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#041B17]/92 via-[#072B24]/42 to-[#041B17]/40" />

          {/* Floating Glass Brand Lockup */}
          <div className="relative z-10 inline-flex items-center gap-3 self-start px-3 py-2 rounded-2xl bg-white/12 backdrop-blur-xl border border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]">
            <DoostChatLogo variant="rail" className="w-10 h-10 rounded-xl" />
            <div className="pr-1">
              <div className="text-white text-lg font-semibold leading-tight tracking-tight">
                DostiChat
              </div>
              <div className="text-[11px] text-white/75 leading-tight">
                Web & Mobile Messaging
              </div>
            </div>
          </div>

          {/* Bottom Frosted Feature & Friends Strip */}
          <div className="relative z-10 space-y-5">
            <div className="flex items-center -space-x-2.5">
              {DOOSTCHAT_FRIEND_PORTRAITS.map((friend, i) => (
                <img
                  key={friend.src}
                  src={friend.src}
                  alt={friend.alt}
                  referrerPolicy="no-referrer"
                  className={`w-11 h-11 rounded-full object-cover border-2 border-white/85 shadow-lg ${BOB_CLASSES[i]}`}
                />
              ))}
            </div>

            <div className="rounded-2xl bg-black/28 backdrop-blur-xl border border-white/18 p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]">
              <h1 className="text-3xl font-semibold leading-tight tracking-tight text-white text-balance">
                Verify your number and start chatting instantly.
              </h1>
              <p className="mt-2.5 text-sm text-white/80 leading-relaxed">
                Mobile number enter karein, SMS OTP verify karein, aur foran apne friends ke sath private ya group messaging shuru karein.
              </p>

              <div className="mt-5 pt-4 border-t border-white/15 grid grid-cols-3 gap-3 text-white/90">
                <div className="flex items-center gap-2 text-xs font-medium">
                  <Phone className="w-3.5 h-3.5 text-[#7CE0CB] shrink-0" />
                  <span>SMS OTP</span>
                </div>
                <div className="flex items-center gap-2 text-xs font-medium">
                  <MessageSquare className="w-3.5 h-3.5 text-[#7CE0CB] shrink-0" />
                  <span>Voice & Media</span>
                </div>
                <div className="flex items-center gap-2 text-xs font-medium">
                  <Users className="w-3.5 h-3.5 text-[#7CE0CB] shrink-0" />
                  <span>Groups</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Frosted Glass Auth Form Panel */}
        <div className="lg:col-span-6 p-7 sm:p-10 md:p-12 flex flex-col justify-center bg-[#091F1C]/58 backdrop-blur-2xl text-white">
          {/* Mobile Brand Lockup */}
          <div className="lg:hidden mb-6 inline-flex items-center gap-2.5 self-start px-3 py-1.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20">
            <DoostChatLogo variant="inline" />
            <span className="text-lg font-semibold tracking-tight text-white">
              DostiChat
            </span>
          </div>

          {/* Step Indicator */}
          <div className="mb-5 flex items-center gap-2 text-xs text-white/60 flex-wrap">
            <span
              className={
                step === 'number'
                  ? 'font-semibold text-[#7CE0CB]'
                  : 'inline-flex items-center gap-1 text-white/90'
              }
            >
              {step === 'otp' && <Check className="w-3.5 h-3.5 text-[#7CE0CB]" />}
              1. Number
            </span>
            <span aria-hidden="true">·</span>
            <span className={step === 'otp' ? 'font-semibold text-[#7CE0CB]' : ''}>
              2. SMS OTP
            </span>
            <span aria-hidden="true">·</span>
            <span>3. Verify</span>
            <span aria-hidden="true">·</span>
            <span>4. Start Chat</span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            {step === 'number' ? 'Enter your mobile number' : 'Enter verification code'}
          </h2>
          <p className="mt-2 text-sm text-white/75 leading-relaxed">
            {step === 'number'
              ? 'Hum aap ke number par 6-digit SMS OTP code bhejenge.'
              : `6-digit SMS code sent to ${fullE164}.`}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-2xl bg-red-500/18 backdrop-blur-md border border-red-300/35 px-4 py-3 text-xs leading-relaxed text-red-100 space-y-2"
            >
              <div className="font-medium">{error}</div>
              {setupHint && (
                <div className="text-[11.5px] text-red-100/90 space-y-1">
                  <div>To activate real SMS OTP in Firebase Console:</div>
                  <div>
                    1. Open <span className="font-semibold text-white">Authentication → Sign-in method → Phone</span> and enable it.
                  </div>
                  {currentDomain && (
                    <div>
                      2. Under <span className="font-semibold text-white">Settings → Authorized domains</span>, add{' '}
                      <span className="font-mono break-all text-white">{currentDomain}</span>.
                    </div>
                  )}
                  <div>
                    3. Optional: add a test phone number & fixed OTP code for free testing.
                  </div>
                </div>
              )}
            </div>
          )}

          {info && !error && (
            <div className="mt-5 rounded-2xl bg-[#13A88A]/22 backdrop-blur-md border border-[#7CE0CB]/40 px-4 py-3 text-xs leading-relaxed text-[#D6F7EF]">
              {info}
            </div>
          )}

          {step === 'number' ? (
            <form onSubmit={handleSendSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="mobile-number-input"
                  className="block text-xs font-medium text-white/85 mb-2"
                >
                  Mobile Number
                </label>
                <div className="flex gap-2.5">
                  <select
                    aria-label="Country code"
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="min-h-[50px] px-3 rounded-2xl bg-white/[0.11] backdrop-blur-md border border-white/20 text-sm text-white font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#7CE0CB]/60 focus:border-[#7CE0CB]/70 transition-all shrink-0 [&>option]:bg-[#0B221E] [&>option]:text-white"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    id="mobile-number-input"
                    type="tel"
                    inputMode="tel"
                    autoFocus
                    value={localNumber}
                    onChange={(e) => setLocalNumber(e.target.value.replace(/[^\d\s-]/g, ''))}
                    placeholder="300 1234567"
                    className="flex-1 min-w-0 min-h-[50px] px-4 rounded-2xl bg-white/[0.11] backdrop-blur-md border border-white/20 text-sm sm:text-base text-white placeholder:text-white/45 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#7CE0CB]/60 focus:border-[#7CE0CB]/70 focus:bg-white/[0.16] transition-all"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy || googleBusy}
                className="w-full min-h-[50px] px-5 py-3 rounded-2xl bg-gradient-to-r from-[#0F9B80] to-[#0B6E5C] hover:from-[#12B091] hover:to-[#0C7C68] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 border border-white/20 shadow-[0_12px_32px_rgba(15,155,128,0.35),inset_0_1px_0_rgba(255,255,255,0.28)] active:scale-[0.985] transition-all cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Phone className="w-4 h-4" />
                )}
                Send SMS OTP
                <ArrowRight className="w-4 h-4 ml-1" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifySubmit} className="mt-6 space-y-5">
              <div>
                <label className="block text-xs font-medium text-white/85 mb-2.5">
                  6-Digit SMS Code
                </label>
                <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        otpRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                      maxLength={6}
                      value={digit}
                      onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      aria-label={`OTP digit ${idx + 1}`}
                      className="h-13 w-full text-center text-lg font-semibold font-mono tabular-nums rounded-2xl bg-white/[0.12] backdrop-blur-md border border-white/22 text-white focus:outline-none focus:ring-2 focus:ring-[#7CE0CB]/70 focus:border-[#7CE0CB] focus:bg-white/[0.2] transition-all"
                    />
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={busy || otpDigits.join('').length < 6}
                className="w-full min-h-[50px] px-5 py-3 rounded-2xl bg-gradient-to-r from-[#0F9B80] to-[#0B6E5C] hover:from-[#12B091] hover:to-[#0C7C68] disabled:opacity-55 text-white text-sm font-semibold flex items-center justify-center gap-2 border border-white/20 shadow-[0_12px_32px_rgba(15,155,128,0.35),inset_0_1px_0_rgba(255,255,255,0.28)] active:scale-[0.985] transition-all cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                Verify OTP & Open Account
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep('number');
                    setConfirmation(null);
                    setOtpDigits(['', '', '', '', '', '']);
                    setError('');
                    setInfo('');
                  }}
                  className="text-white/75 hover:text-white font-medium cursor-pointer transition-colors"
                >
                  Change number
                </button>

                <button
                  type="button"
                  disabled={resendTimer > 0 || busy}
                  onClick={() => void sendOtpCode(fullE164)}
                  className="inline-flex items-center gap-1 font-medium text-[#7CE0CB] disabled:text-white/40 hover:underline cursor-pointer disabled:no-underline"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend OTP'}
                </button>
              </div>
            </form>
          )}

          {/* Glass Divider + Google Sign-In */}
          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-white/15" />
            <span className="text-[11px] text-white/55 whitespace-nowrap">or continue with</span>
            <div className="h-px flex-1 bg-white/15" />
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={busy || googleBusy}
            className="w-full min-h-[46px] px-4 rounded-2xl border border-white/22 bg-white/[0.09] hover:bg-white/[0.16] backdrop-blur-md text-white text-sm font-medium flex items-center justify-center gap-2 transition-all active:scale-[0.985] cursor-pointer"
          >
            {googleBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[#7CE0CB]" />
            )}
            Google Account
          </button>

          {/* Invisible reCAPTCHA container */}
          <div ref={recaptchaHostRef} className="hidden" />

          <div className="mt-7 pt-5 border-t border-white/12 flex items-center gap-2 text-xs text-white/60">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>Your mobile number stays private and only matches exact friend searches.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
