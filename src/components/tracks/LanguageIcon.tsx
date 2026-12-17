import { Code2, Coffee, Cpu, Database, FileCode2, Globe, Terminal } from 'lucide-react';

interface LanguageIconProps {
  iconName: string;
  className?: string;
}

export function LanguageIcon({ iconName, className = 'w-5 h-5' }: LanguageIconProps) {
  switch (iconName) {
    case 'Code2':
      return <Code2 className={className} aria-hidden="true" />;
    case 'FileCode2':
      return <FileCode2 className={className} aria-hidden="true" />;
    case 'Globe':
      return <Globe className={className} aria-hidden="true" />;
    case 'Database':
      return <Database className={className} aria-hidden="true" />;
    case 'Cpu':
      return <Cpu className={className} aria-hidden="true" />;
    case 'Coffee':
      return <Coffee className={className} aria-hidden="true" />;
    case 'Terminal':
    default:
      return <Terminal className={className} aria-hidden="true" />;
  }
}
