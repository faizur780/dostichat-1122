import { useRef, useState } from 'react';
import { Camera, Check, Loader2, LogOut, X } from 'lucide-react';
import { compressAvatar } from '../lib/media';
import { LIMITS, normalizePhoneKey, sanitizeUsername } from '../lib/validation';
import { saveUserProfile } from '../services/chatService';
import type { UserPrivate } from '../types/chat';
import { Avatar } from './Avatar';

interface ProfileModalProps {
  mode: 'onboarding' | 'edit';
  uid: string;
  email: string;
  phoneFromAuth: string;
  defaultName: string;
  defaultPhoto: string;
  existingProfile: UserPrivate | null;
  onSaved: () => void;
  onClose?: () => void;
  onSignOut?: () => void;
}

export function ProfileModal({
  mode,
  uid,
  email,
  phoneFromAuth,
  defaultName,
  defaultPhoto,
  existingProfile,
  onSaved,
  onClose,
  onSignOut,
}: ProfileModalProps) {
  const [displayName, setDisplayName] = useState(
    existingProfile?.displayName || defaultName || '',
  );
  const [username, setUsername] = useState(existingProfile?.username || '');
  const [phoneNumber, setPhoneNumber] = useState(
    existingProfile?.phoneNumber || phoneFromAuth || '+92 ',
  );
  const [bio, setBio] = useState(
    existingProfile?.bio || 'Available on DostiChat',
  );
  const [photoURL, setPhotoURL] = useState(existingProfile?.photoURL || defaultPhoto || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [savedToast, setSavedToast] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const dataUrl = await compressAvatar(file);
      setPhotoURL(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process photo.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSavedToast(false);

    if (!displayName.trim()) {
      setError('Display name is required.');
      return;
    }

    const cleanPhoneKey = normalizePhoneKey(phoneNumber);
    if (cleanPhoneKey.length < LIMITS.PHONE_KEY_MIN) {
      setError('Enter your mobile number with country code (e.g. +92 300 1234567) so friends can find you.');
      return;
    }

    setBusy(true);
    try {
      await saveUserProfile({
        uid,
        email,
        displayName,
        username: sanitizeUsername(username),
        bio,
        photoURL,
        phoneNumber,
        phoneVerified: Boolean(phoneFromAuth) || Boolean(existingProfile?.phoneVerified),
        existingProfile,
      });
      setSavedToast(true);
      onSaved();
      if (mode === 'edit' && onClose) {
        setTimeout(() => onClose(), 350);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setBusy(false);
    }
  };

  const inner = (
    <div className="w-full max-w-lg bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xl">
      <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#111B21] dark:text-slate-100">
            {mode === 'onboarding' ? 'Complete your profile' : 'Profile & Status'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {mode === 'onboarding'
              ? 'Apna naam aur mobile number save karein taake friends aap ko add kar sakein.'
              : 'Update your photo, status, and searchable mobile number.'}
          </p>
        </div>
        {mode === 'edit' && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto quiet-scroll">
        {/* Avatar picker */}
        <div className="flex items-center gap-5">
          <div className="relative">
            <Avatar src={photoURL} name={displayName || 'User'} size="xl" />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Upload profile photo"
              className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#0B6E5C] hover:bg-[#09594A] text-white flex items-center justify-center border-2 border-white dark:border-[#111B21] cursor-pointer"
            >
              <Camera className="w-4 h-4" />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoPick}
              className="hidden"
            />
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
            <div className="font-medium text-sm text-[#111B21] dark:text-slate-100">
              Profile Photo
            </div>
            <div>JPG, PNG or WebP. Resized automatically for fast loading.</div>
            {photoURL && (
              <button
                type="button"
                onClick={() => setPhotoURL('')}
                className="text-red-600 dark:text-red-400 hover:underline cursor-pointer"
              >
                Remove photo
              </button>
            )}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 px-4 py-2.5 text-xs text-red-700 dark:text-red-300"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="profile-display-name"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Display Name
            </label>
            <input
              id="profile-display-name"
              type="text"
              maxLength={LIMITS.DISPLAY_NAME_MAX}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Ayesha Khan"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] border border-slate-200 dark:border-slate-700 text-sm text-[#111B21] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/35 focus:border-[#0B6E5C]"
            />
          </div>

          <div>
            <label
              htmlFor="profile-username"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Username (optional)
            </label>
            <input
              id="profile-username"
              type="text"
              maxLength={LIMITS.USERNAME_MAX}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="ayesha.k"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] border border-slate-200 dark:border-slate-700 text-sm text-[#111B21] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/35 focus:border-[#0B6E5C]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="profile-phone"
            className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
          >
            <span>Mobile Number (with country code)</span>
            {(Boolean(phoneFromAuth) || existingProfile?.phoneVerified) && (
              <span className="inline-flex items-center gap-1 text-[#0B6E5C] dark:text-[#7CD7C3]">
                <Check className="w-3.5 h-3.5" />
                OTP Verified
              </span>
            )}
          </label>
          <input
            id="profile-phone"
            type="tel"
            readOnly={Boolean(phoneFromAuth)}
            maxLength={LIMITS.PHONE_DISPLAY_MAX}
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
            placeholder="+92 300 1234567"
            className={`w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm text-[#111B21] dark:text-slate-100 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/35 focus:border-[#0B6E5C] ${
              phoneFromAuth
                ? 'bg-slate-100 dark:bg-[#182329] opacity-85 cursor-not-allowed'
                : 'bg-[#F4F6F5] dark:bg-[#1E2A31]'
            }`}
          />
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {phoneFromAuth
              ? 'Verified via SMS OTP. Friends can search this exact number to message you.'
              : 'Friends search this exact number to add you. Only your public name and avatar are shown.'}
          </p>
        </div>

        <div>
          <label
            htmlFor="profile-bio"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
          >
            About / Status
          </label>
          <textarea
            id="profile-bio"
            rows={2}
            maxLength={LIMITS.BIO_MAX}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Busy right now · Message anytime"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] border border-slate-200 dark:border-slate-700 text-sm text-[#111B21] dark:text-slate-100 resize-none focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/35 focus:border-[#0B6E5C]"
          />
        </div>

        {email && (
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between pt-1">
            <span>Signed in as</span>
            <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[65%]">
              {email}
            </span>
          </div>
        )}

        <div className="pt-2 flex items-center justify-between gap-3">
          {onSignOut ? (
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          ) : (
            <div />
          )}

          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] px-6 rounded-xl bg-[#0B6E5C] hover:bg-[#09594A] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : savedToast ? (
              <Check className="w-4 h-4" />
            ) : null}
            {mode === 'onboarding' ? 'Save & Start Chatting' : savedToast ? 'Saved' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );

  if (mode === 'onboarding') {
    return (
      <div className="min-h-screen w-full bg-[#F4F6F5] dark:bg-[#0B141A] flex items-center justify-center p-4">
        {inner}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      {inner}
    </div>
  );
}
