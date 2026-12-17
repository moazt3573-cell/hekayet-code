import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  ClipboardList,
  Code2,
  Compass,
  GraduationCap,
  Layers,
  LayoutDashboard,
  NotebookPen,
  Search,
  Settings,
  ShieldCheck,
  Swords,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getCurriculum, getLanguages } from '../../lib/curriculumLoader';

interface CommandItem {
  id: string;
  label: string;
  sublabel: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { settings, dict, isTeacherOrAdmin, isAdmin } = useApp();
  const isEn = settings.locale === 'en';
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const items = useMemo<CommandItem[]>(() => {
    const core: CommandItem[] = [
      { id: 'nav-dashboard', label: dict.nav.dashboard, sublabel: '/dashboard', to: '/dashboard', icon: LayoutDashboard },
      { id: 'nav-my-course', label: dict.nav.myCourse, sublabel: '/my-course', to: '/my-course', icon: BookOpen },
      { id: 'nav-assignments', label: dict.nav.assignments, sublabel: '/assignments', to: '/assignments', icon: ClipboardList },
      { id: 'nav-mistakes', label: dict.nav.mistakes, sublabel: '/mistakes', to: '/mistakes', icon: NotebookPen },
      { id: 'nav-icpc', label: dict.nav.icpc, sublabel: '/icpc', to: '/icpc', icon: Trophy },
      { id: 'nav-resources', label: dict.nav.resources, sublabel: '/resources', to: '/resources', icon: BookOpen },
      { id: 'nav-tracks', label: dict.nav.learn, sublabel: '/tracks', to: '/tracks', icon: Compass },
      { id: 'nav-arena', label: dict.nav.arena, sublabel: '/arena', to: '/arena', icon: Swords },
      { id: 'nav-playground', label: dict.nav.playground, sublabel: '/playground', to: '/playground', icon: Code2 },
      { id: 'nav-review', label: dict.nav.review, sublabel: '/review', to: '/review', icon: Layers },
      { id: 'nav-leaderboard', label: dict.nav.leaderboard, sublabel: '/leaderboard', to: '/leaderboard', icon: Trophy },
      { id: 'nav-join', label: dict.nav.joinClass, sublabel: '/join', to: '/join', icon: Users },
      {
        id: 'nav-teach',
        label: isTeacherOrAdmin ? dict.nav.teach : dict.nav.teacherApply,
        sublabel: isTeacherOrAdmin ? '/teach' : '/teacher-apply',
        to: isTeacherOrAdmin ? '/teach' : '/teacher-apply',
        icon: GraduationCap,
      },
      ...(isAdmin ? [{ id: 'nav-admin', label: dict.nav.admin, sublabel: '/admin', to: '/admin', icon: ShieldCheck }] : []),
      { id: 'nav-privacy', label: dict.nav.privacy, sublabel: '/privacy', to: '/privacy', icon: ShieldCheck },
      { id: 'nav-profile', label: dict.nav.profile, sublabel: '/profile', to: '/profile', icon: User },
      { id: 'nav-settings', label: dict.nav.settings, sublabel: '/settings', to: '/settings', icon: Settings },
    ];

    const langs = getLanguages().filter((l) => l.status === 'active');
    for (const lang of langs) {
      const curr = getCurriculum(lang.id);
      for (const lvl of curr.levels) {
        if (lvl.status !== 'available') continue;
        for (const lesson of lvl.lessons) {
          if (lesson.status !== 'available') continue;
          core.push({
            id: `lesson-${lang.id}-${lesson.id}`,
            label: `${lesson.id} — ${lesson.title}`,
            sublabel: `${isEn ? lang.nameEn : lang.nameAr} · ${isEn ? `Level ${lvl.level}` : `المستوى ${lvl.level}`}`,
            to: `/lesson/${lang.id}/${lesson.id}`,
            icon: BookOpen,
          });
        }
      }
    }

    return core;
  }, [dict.nav, isEn]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 12);
    return items
      .filter(
        (i) =>
          i.label.toLowerCase().includes(q) ||
          i.sublabel.toLowerCase().includes(q),
      )
      .slice(0, 14);
  }, [items, query]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-black/60 backdrop-blur-xs"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -12 }}
            transition={{ duration: 0.18 }}
            className="w-full max-w-lg rounded-2xl bg-[var(--hc-surface)] border border-[var(--hc-border)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={dict.nav.openCommand}
          >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--hc-border)]">
          <Search className="w-4 h-4 text-[var(--hc-cyan)] shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isEn ? 'Jump to lesson, track, or page...' : 'ابحث للانتقال السريع إلى درس أو صفحة...'
            }
            className="flex-1 bg-transparent text-sm text-[var(--hc-text)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'إغلاق'}
            className="text-[var(--hc-muted)] hover:text-[var(--hc-text)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-[var(--hc-border)]/50">
          {filtered.length === 0 ? (
            <p className="p-6 text-center text-xs text-[var(--hc-muted)]">
              {isEn ? 'No matching routes or lessons.' : 'لا توجد نتائج مطابقة.'}
            </p>
          ) : (
            filtered.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    navigate(item.to);
                    onClose();
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-[var(--hc-surface-2)]/70 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 text-[var(--hc-cyan)] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-[var(--hc-text)] truncate">
                        {item.label}
                      </p>
                      <p className="text-[11px] text-[var(--hc-muted)] truncate">{item.sublabel}</p>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
