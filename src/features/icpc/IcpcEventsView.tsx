import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Medal,
  Plus,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { UPCOMING_ICPC_STYLE_EVENTS } from '../../data/icpcProblems';
import {
  createAcademyEvent,
  loadAcademyEvents,
  toggleEventRegistration,
} from '../../lib/icpcService';
import {
  IcpcAcademyEventDoc,
  IcpcAcademyProgress,
  IcpcEventKind,
} from '../../types/icpcAcademy';

interface IcpcEventsViewProps {
  progress: IcpcAcademyProgress;
  userUid?: string;
  userDisplayName: string;
  isTeacherOrAdmin: boolean;
  isEn: boolean;
  onOpenAuth: () => void;
}

const SEEDED_ACADEMY_EVENTS: IcpcAcademyEventDoc[] = [
  {
    id: 'seed_weekly_sprint',
    kind: 'weekly_sprint',
    titleAr: 'سباق الأكاديمية الأسبوعي — 2 ساعة (كل جمعة)',
    titleEn: 'Academy Weekly 2-Hour Sprint (Every Friday)',
    descriptionAr: 'تحدي أسبوعي سريع بـ 6 مسائل متدرجة لقياس السرعة وتجنب عقوبة الـ WA.',
    descriptionEn: 'Weekly 2-hour speed workout with 6 progressive tasks to sharpen accuracy.',
    date: '2026-12-18 19:00',
    durationMin: 120,
    contestSetId: 'mock_set_2_speed',
    locationOrLink: 'Hekayet Code Arena · Online',
    isExternalOfficial: false,
    registeredUids: [],
    registeredTeamIds: [],
    authorId: 'platform',
  },
  {
    id: 'seed_monthly_mock',
    kind: 'monthly_mock',
    titleAr: 'محاكاة الـ 5 ساعات الشهرية (ECPC-Style)',
    titleEn: 'Monthly 5-Hour Full Endurance Mock (ECPC-Style)',
    descriptionAr: 'تجربة كاملة لفرق من 3 طلاب على جهاز واحد مع تجميد الترتيب في الساعة الأخيرة.',
    descriptionEn: 'Full 3-member 1-PC team simulation with last-hour scoreboard freeze.',
    date: '2026-12-26 14:00',
    durationMin: 300,
    contestSetId: 'mock_set_3_ecpc',
    locationOrLink: 'Hekayet Code Arena · Online',
    isExternalOfficial: false,
    registeredUids: [],
    registeredTeamIds: [],
    authorId: 'platform',
  },
  {
    id: 'seed_bootcamp_week',
    kind: 'bootcamp_week',
    titleAr: 'أسبوع معسكر الخوارزميات والجراف التمهيدي',
    titleEn: 'Graphs & DP Intensive Bootcamp Week',
    descriptionAr: 'مراجعة مكثفة لمسارات BFS/Dijkstra/DP قبل التصفيات الجامعية.',
    descriptionEn: '7-day intensive sprint on BFS, Dijkstra, DSU, and 1D/Grid DP.',
    date: '2027-01-03 18:00',
    durationMin: 180,
    contestSetId: 'mock_set_1_uni',
    locationOrLink: 'Hekayet Code Curriculum + Contests',
    isExternalOfficial: false,
    registeredUids: [],
    registeredTeamIds: [],
    authorId: 'platform',
  },
  {
    id: 'seed_external_ecpc_note',
    kind: 'external_official',
    titleAr: 'جدول التصفيات الرسمية المصرية والعربية (ECPC / ACPC — خارجي)',
    titleEn: 'Official Egyptian & Regional Qualifiers Schedule (External)',
    descriptionAr: 'مواعيد وتفاصيل التسجيل للموسم الرسمي في الجامعات المصرية.',
    descriptionEn: 'Official registration deadlines and qualification calendar.',
    date: '2027-08-01 09:00',
    durationMin: 300,
    locationOrLink: 'https://icpc.global',
    sourceLabel: 'ICPC / ECPC Official Portal',
    isExternalOfficial: true,
    registeredUids: [],
    registeredTeamIds: [],
    authorId: 'platform',
  },
  ...UPCOMING_ICPC_STYLE_EVENTS.map((u) => ({
    id: u.id,
    kind: 'uni_qualifier' as IcpcEventKind,
    titleAr: u.titleAr,
    titleEn: u.titleEn,
    descriptionAr: u.locationAr,
    descriptionEn: u.locationEn,
    date: u.date,
    durationMin: u.durationMin,
    locationOrLink: u.locationEn,
    isExternalOfficial: false,
    registeredUids: [],
    registeredTeamIds: [],
    authorId: 'platform',
  })),
];

function downloadIcsReminder(ev: IcpcAcademyEventDoc, isEn: boolean) {
  const cleanDate = ev.date.replace(/[-:\s]/g, '').slice(0, 12);
  const dtStart = `${cleanDate}00`;
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HekayetCode//ICPC Academy//EN',
    'BEGIN:VEVENT',
    `UID:${ev.id}@hekayetcode`,
    `DTSTART:${dtStart}`,
    `SUMMARY:${isEn ? ev.titleEn : ev.titleAr}`,
    `DESCRIPTION:${isEn ? ev.descriptionEn : ev.descriptionAr}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${ev.id}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function IcpcEventsView({
  progress,
  userUid,
  userDisplayName,
  isTeacherOrAdmin,
  isEn,
  onOpenAuth,
}: IcpcEventsViewProps) {
  const [events, setEvents] = useState<IcpcAcademyEventDoc[]>(SEEDED_ACADEMY_EVENTS);
  const [showAddForm, setShowAddForm] = useState(false);
  const [kind, setKind] = useState<IcpcEventKind>('weekly_sprint');
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [date, setDate] = useState('2027-01-15 18:00');
  const [durationMin, setDurationMin] = useState(120);
  const [locationOrLink, setLocationOrLink] = useState('');
  const [isExternal, setIsExternal] = useState(false);

  useEffect(() => {
    void loadAcademyEvents().then((dbEvents) => {
      if (dbEvents.length > 0) {
        const merged = [...dbEvents];
        for (const s of SEEDED_ACADEMY_EVENTS) {
          if (!merged.some((e) => e.id === s.id)) merged.push(s);
        }
        setEvents(merged);
      }
    });
  }, []);

  const solvedCount = useMemo(
    () => Object.values(progress.problemStates).filter((p) => p.solved).length,
    [progress.problemStates],
  );

  // Medals earned based on rating, solved count, and completed 5h mock
  const medals = useMemo(() => {
    const bronze = solvedCount >= 5 || progress.rating >= 1000;
    const silver = solvedCount >= 18 || progress.rating >= 1350;
    const gold =
      solvedCount >= 35 ||
      progress.rating >= 1700 ||
      progress.icpcBadges.includes('icpc_5h_finisher');
    return { bronze, silver, gold };
  }, [solvedCount, progress.rating, progress.icpcBadges]);

  const handleToggleReg = async (ev: IcpcAcademyEventDoc) => {
    if (!userUid) {
      onOpenAuth();
      return;
    }
    if (ev.id.startsWith('seed_') || ev.id.startsWith('evt_')) {
      setEvents((prev) =>
        prev.map((item) => {
          if (item.id !== ev.id) return item;
          const exists = item.registeredUids.includes(userUid);
          return {
            ...item,
            registeredUids: exists
              ? item.registeredUids.filter((id) => id !== userUid)
              : [...item.registeredUids, userUid],
          };
        }),
      );
      return;
    }
    const updated = await toggleEventRegistration(ev, userUid);
    setEvents((prev) => prev.map((item) => (item.id === ev.id ? updated : item)));
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !isTeacherOrAdmin || !titleAr.trim()) return;
    const created = await createAcademyEvent({
      kind,
      titleAr: titleAr.trim(),
      titleEn: (titleEn.trim() || titleAr.trim()),
      descriptionAr: isExternal ? 'تأكد من الموقع الرسمي للمسابقة' : 'فعالية تدريبية داخل أكاديمية ICPC',
      descriptionEn: isExternal ? 'Verify on Official Contest Site' : 'ICPC Academy training event',
      date,
      durationMin,
      locationOrLink: locationOrLink.trim() || 'Online',
      isExternalOfficial: isExternal,
      authorId: userUid,
    });
    setEvents((prev) => [created, ...prev]);
    setShowAddForm(false);
    setTitleAr('');
    setTitleEn('');
    setLocationOrLink('');
  };

  return (
    <div className="space-y-6">
      {/* Medals & Printable Certificate Card */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-black text-[var(--hc-text)] flex items-center gap-2">
              <Medal className="w-5 h-5 text-amber-500" />
              <span>{isEn ? 'Academy Medals & Certificate' : 'ميداليات الأكاديمية وشهادة الإنجاز'}</span>
            </h2>
            <p className="text-xs text-[var(--hc-muted)] mt-0.5">
              {isEn
                ? 'Earn Bronze, Silver, and Gold tiers through problem solving, rating growth, and 5-hour mock endurance.'
                : 'احصل على الميداليات البرونزية والفضية والذهبية عبر حل المسائل ورفع التقييم وإتمام محاكاة 5 ساعات.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs print:hidden"
          >
            <Printer className="w-4 h-4" />
            <span>{isEn ? 'Print Certificate' : 'طباعة الشهادة'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            {
              key: 'bronze',
              unlocked: medals.bronze,
              titleAr: 'الميدالية البرونزية',
              titleEn: 'Bronze Qualifier',
              reqAr: 'حل 5 مسائل أو تقييم 1000+',
              reqEn: '5+ solved or 1000+ rating',
              color: 'text-amber-600 border-amber-600/40 bg-amber-600/10',
            },
            {
              key: 'silver',
              unlocked: medals.silver,
              titleAr: 'الميدالية الفضية',
              titleEn: 'Silver Contender',
              reqAr: 'حل 18 مسألة أو تقييم 1350+',
              reqEn: '18+ solved or 1350+ rating',
              color: 'text-slate-300 border-slate-400/40 bg-slate-400/10',
            },
            {
              key: 'gold',
              unlocked: medals.gold,
              titleAr: 'الميدالية الذهبية',
              titleEn: 'Gold Regionalists',
              reqAr: 'حل 35 مسألة أو إنهاء 5 ساعات أو 1700+',
              reqEn: '35+ solved, 5h mock, or 1700+',
              color: 'text-yellow-400 border-yellow-400/50 bg-yellow-400/10',
            },
          ].map((m) => (
            <div
              key={m.key}
              className={`rounded-xl p-4 border transition-all ${
                m.unlocked ? m.color : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)] opacity-60'
              }`}
            >
              <div className="flex items-center justify-between">
                <Award className="w-5 h-5" />
                {m.unlocked && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
              </div>
              <p className="text-sm font-black mt-2 text-[var(--hc-text)]">
                {isEn ? m.titleEn : m.titleAr}
              </p>
              <p className="text-[11px] text-[var(--hc-muted)] mt-0.5">
                {isEn ? m.reqEn : m.reqAr}
              </p>
            </div>
          ))}
        </div>

        {/* Printable Certificate Preview */}
        <div className="rounded-2xl p-5 border-2 border-dashed border-[var(--hc-cyan)]/40 bg-[var(--hc-surface-2)]/70 text-center space-y-1.5">
          <p className="text-[10px] font-mono uppercase tracking-widest text-[var(--hc-cyan)]">
            Hekayet Code · Competitive Training Certificate
          </p>
          <p className="text-base sm:text-xl font-black text-[var(--hc-text)]">{userDisplayName}</p>
          <p className="text-xs text-[var(--hc-muted)]">
            {isEn
              ? `Active Track: ${progress.currentTrack} · Rating: ${progress.rating} Elo · Problems Solved: ${solvedCount}`
              : `المسار الحالي: ${progress.currentTrack} · التقييم: ${progress.rating} Elo · المسائل المحلولة: ${solvedCount}`}
          </p>
        </div>
      </section>

      {/* Events Calendar & Recurring Mocks */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base sm:text-lg font-black text-[var(--hc-text)] flex items-center gap-2">
          <Calendar className="w-5 h-5 text-[var(--hc-cyan)]" />
          <span>{isEn ? 'Recurring Academy & Official Contests Calendar' : 'جدول الفعاليات الدورية والمسابقات الرسمية'}</span>
        </h2>

        {isTeacherOrAdmin && (
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs print:hidden"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'Add Event' : 'إضافة فعالية'}</span>
          </button>
        )}
      </div>

      {showAddForm && isTeacherOrAdmin && (
        <form onSubmit={handleCreateEvent} className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select
            value={kind}
            onChange={(e) => {
              const v = e.target.value as IcpcEventKind;
              setKind(v);
              setIsExternal(v === 'external_official');
            }}
            className="px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-bold"
          >
            <option value="weekly_sprint">{isEn ? 'Weekly Sprint' : 'سباق أسبوعي'}</option>
            <option value="monthly_mock">{isEn ? 'Monthly 5h Mock' : 'محاكاة 5 ساعات شهرية'}</option>
            <option value="bootcamp_week">{isEn ? 'Bootcamp Week' : 'أسبوع معسكر'}</option>
            <option value="uni_qualifier">{isEn ? 'University Qualifier' : 'تصفيات جامعية'}</option>
            <option value="external_official">{isEn ? 'External Official Event' : 'مسابقة رسمية خارجية'}</option>
          </select>
          <input
            type="text"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            placeholder="YYYY-MM-DD HH:mm"
            className="px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-mono"
          />
          <input
            type="text"
            required
            value={titleAr}
            onChange={(e) => setTitleAr(e.target.value)}
            placeholder={isEn ? 'Title (Arabic)' : 'عنوان الفعالية بالعربية'}
            className="px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs"
          />
          <input
            type="text"
            value={titleEn}
            onChange={(e) => setTitleEn(e.target.value)}
            placeholder={isEn ? 'Title (English)' : 'العنوان بالإنجليزية'}
            className="px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs"
          />
          <input
            type="text"
            value={locationOrLink}
            onChange={(e) => setLocationOrLink(e.target.value)}
            placeholder={isEn ? 'Location or Official URL' : 'المكان أو الرابط الرسمي'}
            className="px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs"
          />
          <input
            type="number"
            min={30}
            max={600}
            value={durationMin}
            onChange={(e) => setDurationMin(Number(e.target.value))}
            className="px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs"
          />
          <button type="submit" className="sm:col-span-2 py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs">
            {isEn ? 'Publish Event' : 'نشر الفعالية'}
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {events.map((ev) => {
          const isRegistered = userUid ? ev.registeredUids.includes(userUid) : false;
          return (
            <div
              key={ev.id}
              className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--hc-cyan)]">
                  <span className="uppercase font-black">{ev.kind.replace(/_/g, ' ')}</span>
                  <span className="inline-flex items-center gap-1 text-[var(--hc-muted)] tabular-nums">
                    <Clock className="w-3.5 h-3.5" />
                    {ev.date} · {ev.durationMin}m
                  </span>
                </div>
                <h3 className="text-sm sm:text-base font-black text-[var(--hc-text)]">
                  {isEn ? ev.titleEn : ev.titleAr}
                </h3>
                <p className="text-xs text-[var(--hc-muted)]">
                  {isEn ? ev.descriptionEn : ev.descriptionAr}
                </p>

                {ev.isExternalOfficial && (
                  <div className="rounded-xl p-2.5 bg-amber-500/10 border border-amber-500/35 text-[11px] font-extrabold text-amber-600 dark:text-amber-300 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      {isEn ? 'Verify on Official Contest Site' : 'تأكد من الموقع الرسمي للمسابقة'}
                    </span>
                    {ev.locationOrLink?.startsWith('http') && (
                      <a
                        href={ev.locationOrLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 underline shrink-0"
                      >
                        <span>{isEn ? 'Official' : 'الموقع'}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--hc-border)]">
                <button
                  type="button"
                  onClick={() => void handleToggleReg(ev)}
                  className={`flex-1 py-2 px-3 rounded-xl text-xs font-extrabold border ${
                    isRegistered
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                      : 'hc-gradient-bg border-transparent'
                  }`}
                >
                  {isRegistered
                    ? isEn
                      ? 'Registered ✓'
                      : 'مسجّل ✓'
                    : isEn
                    ? 'Register Interest'
                    : 'سجّل حضورك'}
                </button>
                <button
                  type="button"
                  onClick={() => downloadIcsReminder(ev, isEn)}
                  className="px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-text)] inline-flex items-center gap-1.5 hover:border-[var(--hc-cyan)]"
                >
                  <Download className="w-3.5 h-3.5 text-[var(--hc-cyan)]" />
                  <span>.ics</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
