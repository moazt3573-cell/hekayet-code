import { useEffect, useState } from 'react';
import { Bell, Check, Loader2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { loadUserInterests, saveLanguageInterest } from '../../lib/interestService';
import { LanguageId } from '../../types/user';

interface NotifyTrackButtonProps {
  langId: LanguageId;
  className?: string;
  size?: 'sm' | 'md';
}

const INTEREST_EVENT = 'hc-language-interests-updated';

export function NotifyTrackButton({
  langId,
  className = '',
  size = 'sm',
}: NotifyTrackButtonProps) {
  const { user, settings, dict, setAuthModalOpen } = useApp();
  const isEn = settings.locale === 'en';
  const [notified, setNotified] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setNotified(false);
      return;
    }
    void loadUserInterests(user.uid).then((map) => {
      if (!cancelled) setNotified(Boolean(map[langId]));
    });

    const onCustomUpdate = (e: Event) => {
      const detail = (e as CustomEvent<Record<string, boolean>>).detail;
      if (detail && langId in detail) {
        setNotified(Boolean(detail[langId]));
      }
    };
    window.addEventListener(INTEREST_EVENT, onCustomUpdate);
    return () => {
      cancelled = true;
      window.removeEventListener(INTEREST_EVENT, onCustomUpdate);
    };
  }, [user, langId]);

  const handleClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (saving || notified) return;

    setSaving(true);
    try {
      const updated = await saveLanguageInterest(user.uid, langId);
      setNotified(true);
      window.dispatchEvent(new CustomEvent(INTEREST_EVENT, { detail: updated }));
    } catch {
      // ignore — error handler logs details
    } finally {
      setSaving(false);
    }
  };

  const sizeClasses =
    size === 'md' ? 'px-4 py-2.5 text-xs sm:text-sm' : 'px-3 py-1.5 text-xs';

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={saving || notified}
      aria-pressed={notified}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl font-bold transition-all whitespace-nowrap shrink-0 ${sizeClasses} ${
        notified
          ? 'bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 cursor-default'
          : 'bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25'
      } ${className}`}
    >
      {saving ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
      ) : notified ? (
        <Check className="w-3.5 h-3.5" aria-hidden="true" />
      ) : (
        <Bell className="w-3.5 h-3.5" aria-hidden="true" />
      )}
      <span>
        {notified
          ? dict.common.notifiedSaved
          : !user
            ? isEn
              ? dict.common.notifyMe
              : dict.common.notifyMe
            : dict.common.notifyMe}
      </span>
    </button>
  );
}
