import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { CharacterAvatar } from '../../components/brand/CharacterAvatar';

export function NotFoundPage() {
  const { settings, dict } = useApp();
  const isEn = settings.locale === 'en';
  const HomeArrow = isEn ? ArrowLeft : ArrowRight;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-xl mx-auto px-4 py-20 text-center space-y-5"
    >
      <CharacterAvatar who="student" mood="shocked" size={84} className="mx-auto" />
      <p className="font-mono text-sm font-bold text-rose-700 dark:text-rose-400" dir="ltr">
        404 · PageNotFoundError
      </p>
      <h1 className="text-2xl sm:text-3xl font-black text-[var(--hc-text)]">
        {isEn
          ? 'Koko got lost in the routes! This page does not exist'
          : 'كوكو تاه في المسارات! الصفحة دي مش موجودة'}
      </h1>
      <p className="text-sm text-[var(--hc-muted)]">
        {isEn
          ? 'The link you opened seems broken or moved. Let’s head back to the learning map or home page.'
          : 'يبدو إن الرابط اللي فتحته غلط أو اتنقل. خلينا نرجع لخريطة المستويات أو الصفحة الرئيسية.'}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl hc-gradient-bg font-extrabold text-sm hover:brightness-105"
        >
          <HomeArrow className="w-4 h-4" aria-hidden="true" />
          <span>{dict.nav.home}</span>
        </Link>
        <Link
          to="/map"
          className="px-5 py-2.5 rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] text-[var(--hc-text)] font-bold text-sm hover:border-[var(--hc-cyan)]"
        >
          {dict.nav.map}
        </Link>
      </div>
    </motion.div>
  );
}
