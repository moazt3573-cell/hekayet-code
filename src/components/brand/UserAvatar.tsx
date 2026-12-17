import { CharacterAvatar } from './CharacterAvatar';

interface UserAvatarProps {
  displayName?: string;
  photoURL?: string;
  avatarChoice?: string;
  size?: number;
  className?: string;
}

export function UserAvatar({
  displayName = 'User',
  photoURL,
  avatarChoice = 'koko',
  size = 44,
  className = '',
}: UserAvatarProps) {
  if (avatarChoice === 'google' && photoURL) {
    return (
      <img
        src={photoURL}
        alt={displayName}
        referrerPolicy="no-referrer"
        style={{ width: size, height: size }}
        className={`rounded-2xl object-cover border border-[var(--hc-border)] shrink-0 ${className}`}
      />
    );
  }

  if (avatarChoice === 'siraj') {
    return <CharacterAvatar who="teacher" mood="happy" size={size} className={className} />;
  }

  if (avatarChoice === 'siraj_proud') {
    return <CharacterAvatar who="teacher" mood="proud" size={size} className={className} />;
  }

  if (avatarChoice === 'koko_celebrating') {
    return <CharacterAvatar who="student" mood="celebrating" size={size} className={className} />;
  }

  if (avatarChoice === 'initials' || (!avatarChoice && photoURL)) {
    if (photoURL) {
      return (
        <img
          src={photoURL}
          alt={displayName}
          referrerPolicy="no-referrer"
          style={{ width: size, height: size }}
          className={`rounded-2xl object-cover border border-[var(--hc-border)] shrink-0 ${className}`}
        />
      );
    }
    const letter = displayName.trim().charAt(0).toUpperCase() || 'H';
    return (
      <div
        style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
        className={`rounded-2xl bg-gradient-to-br from-cyan-400 to-violet-500 text-[var(--hc-on-gradient)] font-black flex items-center justify-center shrink-0 ${className}`}
      >
        {letter}
      </div>
    );
  }

  return <CharacterAvatar who="student" mood="proud" size={size} className={className} />;
}
