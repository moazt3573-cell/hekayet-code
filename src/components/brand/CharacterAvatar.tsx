import { BotMood, SpeakerRole } from '../../types/curriculum';

interface CharacterAvatarProps {
  who: SpeakerRole;
  mood?: BotMood;
  size?: number;
  className?: string;
}

export function CharacterAvatar({
  who,
  mood = 'happy',
  size = 48,
  className = '',
}: CharacterAvatarProps) {
  if (who === 'teacher') {
    return <SirajAvatar mood={mood} size={size} className={className} />;
  }
  return <KokoAvatar mood={mood} size={size} className={className} />;
}

function SirajAvatar({
  mood,
  size,
  className,
}: {
  mood: BotMood;
  size: number;
  className: string;
}) {
  const lampGlow =
    mood === 'celebrating' || mood === 'proud'
      ? '#FBBF24'
      : mood === 'shocked'
      ? '#FB7185'
      : '#22D3EE';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      role="img"
      aria-label="الأستاذ سراج"
    >
      {/* Lamp antenna */}
      <line x1="32" y1="17" x2="32" y2="10" stroke="#22D3EE" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="32" cy="7.5" r="4.5" fill={lampGlow} fillOpacity="0.28" />
      <path
        d="M28.5 9.5C28.5 7.4 30 5.8 32 5.8C34 5.8 35.5 7.4 35.5 9.5C35.5 10.9 34.4 12 33.4 12.6H30.6C29.6 12 28.5 10.9 28.5 9.5Z"
        fill={lampGlow}
      />

      {/* Side ear bolts */}
      <rect x="7" y="29" width="5" height="12" rx="2.5" fill="#0E7490" />
      <rect x="52" y="29" width="5" height="12" rx="2.5" fill="#0E7490" />

      {/* Head chassis */}
      <rect
        x="12"
        y="17"
        width="40"
        height="36"
        rx="13"
        fill="#13223D"
        stroke="#22D3EE"
        strokeWidth="2.4"
      />

      {/* Visor screen */}
      <rect x="17" y="23" width="30" height="20" rx="8" fill="#091022" />

      {/* Wise glasses bridge */}
      <circle cx="25" cy="32" r="5.5" stroke="#22D3EE" strokeWidth="1.3" strokeOpacity="0.55" />
      <circle cx="39" cy="32" r="5.5" stroke="#22D3EE" strokeWidth="1.3" strokeOpacity="0.55" />
      <line x1="30.5" y1="32" x2="33.5" y2="32" stroke="#22D3EE" strokeWidth="1.3" strokeOpacity="0.55" />

      {/* Eyes by mood */}
      {mood === 'happy' && (
        <>
          <path d="M22.5 32.5C23.4 30.5 26.6 30.5 27.5 32.5" stroke="#22D3EE" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M36.5 32.5C37.4 30.5 40.6 30.5 41.5 32.5" stroke="#22D3EE" strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}
      {mood === 'proud' && (
        <>
          <path d="M22.2 31.5L27.5 32.5" stroke="#34D399" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="25" cy="33" r="1.8" fill="#34D399" />
          <path d="M41.8 31.5L36.5 32.5" stroke="#34D399" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="39" cy="33" r="1.8" fill="#34D399" />
        </>
      )}
      {mood === 'thinking' && (
        <>
          <circle cx="25" cy="31.5" r="2.2" fill="#22D3EE" />
          <circle cx="39" cy="30.5" r="2.2" fill="#22D3EE" />
          <path d="M36 27.5L42 26.5" stroke="#FBBF24" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {mood === 'confused' && (
        <>
          <circle cx="25" cy="32" r="2.4" fill="#FBBF24" />
          <path d="M36.5 32H41.5" stroke="#FBBF24" strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}
      {mood === 'shocked' && (
        <>
          <circle cx="25" cy="32" r="3" stroke="#FB7185" strokeWidth="2.2" />
          <circle cx="39" cy="32" r="3" stroke="#FB7185" strokeWidth="2.2" />
        </>
      )}
      {mood === 'celebrating' && (
        <>
          <path d="M25 29L25.8 31.2L28 32L25.8 32.8L25 35L24.2 32.8L22 32L24.2 31.2Z" fill="#FBBF24" />
          <path d="M39 29L39.8 31.2L42 32L39.8 32.8L39 35L38.2 32.8L36 32L38.2 31.2Z" fill="#FBBF24" />
        </>
      )}

      {/* Mouth / speaker bar */}
      {mood === 'happy' || mood === 'proud' || mood === 'celebrating' ? (
        <path d="M27 38.5C29 40.8 35 40.8 37 38.5" stroke="#22D3EE" strokeWidth="2.2" strokeLinecap="round" />
      ) : mood === 'shocked' ? (
        <ellipse cx="32" cy="39" rx="3" ry="2.2" stroke="#FB7185" strokeWidth="2" />
      ) : mood === 'confused' ? (
        <path d="M27.5 39C29.5 37.5 31.5 40.5 33.5 38.5C35 37.5 36.2 39.2 37 39" stroke="#FBBF24" strokeWidth="2" strokeLinecap="round" />
      ) : (
        <line x1="28" y1="39" x2="36" y2="39" stroke="#22D3EE" strokeWidth="2.2" strokeLinecap="round" />
      )}

      {/* Collar badge */}
      <path d="M24 53L32 57L40 53" stroke="#22D3EE" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function KokoAvatar({
  mood,
  size,
  className,
}: {
  mood: BotMood;
  size: number;
  className: string;
}) {
  const accent =
    mood === 'celebrating'
      ? '#34D399'
      : mood === 'shocked'
      ? '#FB7185'
      : mood === 'confused'
      ? '#FBBF24'
      : '#D946EF';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      role="img"
      aria-label="كوكو"
    >
      {/* Cute twin antennas */}
      <path d="M22 18L18 10" stroke="#8B5CF6" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="17.5" cy="9" r="3" fill={accent} />
      <path d="M42 18L46 10" stroke="#D946EF" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="46.5" cy="9" r="3" fill={accent} />

      {/* Ear muffs */}
      <circle cx="11" cy="35" r="4.5" fill="#7C3AED" />
      <circle cx="53" cy="35" r="4.5" fill="#C026D3" />

      {/* Round compact head */}
      <rect
        x="13"
        y="18"
        width="38"
        height="34"
        rx="16"
        fill="#1E183D"
        stroke="#A855F7"
        strokeWidth="2.4"
      />

      {/* Face screen */}
      <rect x="18" y="24" width="28" height="21" rx="10" fill="#0D0A21" />

      {/* Eyes */}
      {mood === 'happy' && (
        <>
          <circle cx="25.5" cy="32.5" r="3" fill="#E8ECFF" />
          <circle cx="26.5" cy="31.8" r="1.1" fill="#8B5CF6" />
          <circle cx="38.5" cy="32.5" r="3" fill="#E8ECFF" />
          <circle cx="39.5" cy="31.8" r="1.1" fill="#8B5CF6" />
        </>
      )}
      {mood === 'proud' && (
        <>
          <path d="M22.5 33C23.5 30.5 27.5 30.5 28.5 33" stroke="#34D399" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M35.5 33C36.5 30.5 40.5 30.5 41.5 33" stroke="#34D399" strokeWidth="2.6" strokeLinecap="round" />
        </>
      )}
      {mood === 'confused' && (
        <>
          <circle cx="25.5" cy="32.5" r="3.2" stroke="#FBBF24" strokeWidth="2" />
          <circle cx="25.5" cy="32.5" r="1" fill="#FBBF24" />
          <circle cx="38.5" cy="33" r="1.8" fill="#FBBF24" />
          <path d="M36 28.5L41 29.5" stroke="#FBBF24" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {mood === 'shocked' && (
        <>
          <circle cx="25.5" cy="32.5" r="3.6" fill="#FB7185" fillOpacity="0.2" stroke="#FB7185" strokeWidth="2.2" />
          <circle cx="25.5" cy="32.5" r="1.1" fill="#FB7185" />
          <circle cx="38.5" cy="32.5" r="3.6" fill="#FB7185" fillOpacity="0.2" stroke="#FB7185" strokeWidth="2.2" />
          <circle cx="38.5" cy="32.5" r="1.1" fill="#FB7185" />
        </>
      )}
      {mood === 'thinking' && (
        <>
          <circle cx="25.5" cy="31.5" r="2.5" fill="#C084FC" />
          <circle cx="38.5" cy="31.5" r="2.5" fill="#C084FC" />
          <path d="M23 28L28 28.5" stroke="#C084FC" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {mood === 'celebrating' && (
        <>
          <path d="M22.5 33.5L25.5 29.5L28.5 33.5" stroke="#34D399" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M35.5 33.5L38.5 29.5L41.5 33.5" stroke="#34D399" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}

      {/* Mouth */}
      {mood === 'happy' || mood === 'proud' ? (
        <path d="M28 38.5C30 41 34 41 36 38.5" stroke="#D946EF" strokeWidth="2.2" strokeLinecap="round" />
      ) : mood === 'celebrating' ? (
        <path d="M27 37.5C29 41.5 35 41.5 37 37.5Z" fill="#34D399" />
      ) : mood === 'shocked' ? (
        <circle cx="32" cy="39.5" r="2.6" stroke="#FB7185" strokeWidth="2" />
      ) : mood === 'confused' ? (
        <path d="M28 39.5Q30 37.5 32 39.5T36 39" stroke="#FBBF24" strokeWidth="2" strokeLinecap="round" />
      ) : (
        <circle cx="34" cy="39" r="1.6" fill="#C084FC" />
      )}
    </svg>
  );
}
