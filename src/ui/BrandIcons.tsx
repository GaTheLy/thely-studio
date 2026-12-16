import type { AgentProviderId, Platform } from '../domain/types';
import { useTheme } from '../hooks/useTheme';

interface IconProps {
  size?: number;
  className?: string;
}

/** Resolves a public/ asset cleanly in both Vite dev (`http://`) and packaged Electron (`file://`). */
export function publicAssetUrl(file: string): string {
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    return `./${file}`;
  }
  return `/${file}`;
}

/** TheLy Folded Prism ("Ga") brand mark loaded from /public/thely-logo.png. */
export function TheLyLogo({ size = 24, className = '' }: IconProps) {
  return (
    <img
      src={publicAssetUrl('thely-logo.png')}
      alt=""
      width={size}
      height={size}
      aria-hidden
      className={`shrink-0 rounded-chip object-cover shadow-ring ${className}`}
    />
  );
}

/** Full horizontal [Ga] TheLy wordmark lockup (auto-adapts to dark & light themes). */
export function TheLyWordmark({ height = 24, className = '' }: { height?: number; className?: string }) {
  const { theme } = useTheme();
  return (
    <img
      src={publicAssetUrl(theme === 'dark' ? 'thely-wordmark.png' : 'thely-wordmark-light.png')}
      alt="TheLy"
      style={{ height }}
      className={`w-auto shrink-0 select-none object-contain ${className}`}
    />
  );
}

/** Claude starburst spark mark. */
export function ClaudeIcon({ size = 16, className = '' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={`shrink-0 text-brand-claude ${className}`}>
      <path
        d="M12 2.25L13.7 8.4L19.1 5.1L15.8 10.5L22 12L15.8 13.5L19.1 18.9L13.7 15.6L12 21.75L10.3 15.6L4.9 18.9L8.2 13.5L2 12L8.2 10.5L4.9 5.1L10.3 8.4L12 2.25Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** OpenAI geometric knot mark. */
export function OpenAIIcon({ size = 16, className = '' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={`shrink-0 text-brand-openai ${className}`}>
      <path
        d="M20.3 9.7A4.9 4.9 0 0 0 19.9 5.6A5 5 0 0 0 14.5 3.2A4.9 4.9 0 0 0 10.8 1.5A5 5 0 0 0 6 5A4.9 4.9 0 0 0 2.7 7.4A5 5 0 0 0 3.3 13.2A4.9 4.9 0 0 0 3.7 17.3A5 5 0 0 0 9.1 19.7A4.9 4.9 0 0 0 12.8 21.4A5 5 0 0 0 17.6 17.9A4.9 4.9 0 0 0 20.9 15.5A5 5 0 0 0 20.3 9.7ZM12.8 20A3.7 3.7 0 0 1 10.4 19.1L10.5 19L14.5 16.7C14.7 16.6 14.8 16.4 14.8 16.1V10.5L16.5 11.5V16.3A3.7 3.7 0 0 1 12.8 20ZM4.9 16.6A3.7 3.7 0 0 1 4.5 14.1L4.6 14.2L8.6 16.5C8.8 16.6 9.1 16.6 9.3 16.5L14.1 13.7V15.7L10 18.1A3.7 3.7 0 0 1 4.9 16.6ZM3.9 8.1A3.7 3.7 0 0 1 5.9 6.5V11.2C5.9 11.4 6 11.7 6.2 11.8L11 14.6L9.3 15.6L5.3 13.3A3.7 3.7 0 0 1 3.9 8.1ZM17.6 11.3L12.8 8.5L14.5 7.5L18.5 9.8A3.7 3.7 0 0 1 17.9 16.5V11.8C17.9 11.6 17.8 11.4 17.6 11.3ZM19.3 8.8L19.2 8.7L15.2 6.4C15 6.3 14.7 6.3 14.5 6.4L9.7 9.2V7.2L13.8 4.8A3.7 3.7 0 0 1 19.3 8.8ZM8.9 12.4L7.2 11.4V6.6A3.7 3.7 0 0 1 13.3 3.8L13.2 3.9L9.2 6.2C9 6.3 8.9 6.5 8.9 6.8V12.4ZM9.8 10.4L12 9.1L14.2 10.4V12.9L12 14.2L9.8 12.9V10.4Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Google Gemini four-point star mark. */
export function GeminiIcon({ size = 16, className = '' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={`shrink-0 text-brand-gemini ${className}`}>
      <path
        d="M12 2C12.8 7.4 16.6 11.2 22 12C16.6 12.8 12.8 16.6 12 22C11.2 16.6 7.4 12.8 2 12C7.4 11.2 11.2 7.4 12 2Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Provider SVG icon mapped by AgentProviderId. */
export function ProviderIcon({ provider, size = 16, className = '' }: { provider: AgentProviderId; size?: number; className?: string }) {
  if (provider === 'codex') return <OpenAIIcon size={size} className={className} />;
  if (provider === 'antigravity') return <GeminiIcon size={size} className={className} />;
  return <ClaudeIcon size={size} className={className} />;
}

/** YouTube play badge icon. */
export function YouTubeIcon({ size = 14, className = '' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={`shrink-0 text-brand-youtube ${className}`}>
      <path
        d="M21.6 7.2a2.8 2.8 0 0 0-2-2C17.8 4.7 12 4.7 12 4.7s-5.8 0-7.6.5a2.8 2.8 0 0 0-2 2C1.9 9 1.9 12 1.9 12s0 3 .5 4.8a2.8 2.8 0 0 0 2 2c1.8.5 7.6.5 7.6.5s5.8 0 7.6-.5a2.8 2.8 0 0 0 2-2c.5-1.8.5-4.8.5-4.8s0-3-.5-4.8ZM10 15.2V8.8L15.4 12 10 15.2Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** TikTok musical note icon. */
export function TikTokIcon({ size = 14, className = '' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={`shrink-0 text-brand-tiktok ${className}`}>
      <path
        d="M16.6 5.8A4.6 4.6 0 0 1 15.5 3h-3.1v12.4a2.6 2.6 0 1 1-1.8-2.5V9.7a5.7 5.7 0 1 0 4.9 5.7V9.1a7.6 7.6 0 0 0 4.5 1.5V7.5a4.6 4.6 0 0 1-3.4-1.7Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Instagram camera glyph icon. */
export function InstagramIcon({ size = 14, className = '' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={`shrink-0 text-brand-instagram ${className}`}>
      <rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="2" />
      <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="2" />
      <circle cx="17.3" cy="6.7" r="1.2" fill="currentColor" />
    </svg>
  );
}

/** LinkedIn monogram badge icon. */
export function LinkedInIcon({ size = 14, className = '' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={`shrink-0 text-brand-linkedin ${className}`}>
      <path
        d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2ZM8.3 18.2H5.8V10h2.5v8.2ZM7.1 8.9a1.45 1.45 0 1 1 0-2.9 1.45 1.45 0 0 1 0 2.9ZM18.2 18.2h-2.5v-4c0-1 0-2.2-1.3-2.2s-1.5 1-1.5 2.1v4.1h-2.5V10h2.4v1.1h.1a2.6 2.6 0 0 1 2.4-1.3c2.5 0 3 1.7 3 3.8v4.6Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Medium geometric ellipses icon. */
export function MediumIcon({ size = 14, className = '' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={`shrink-0 text-brand-medium ${className}`}>
      <ellipse cx="6.5" cy="12" rx="4.5" ry="5" fill="currentColor" />
      <ellipse cx="14.5" cy="12" rx="2.4" ry="4.6" fill="currentColor" />
      <ellipse cx="19.6" cy="12" rx="1" ry="4.1" fill="currentColor" />
    </svg>
  );
}

/** Platform SVG icon mapped by Platform. */
export function PlatformIcon({ platform, size = 14, className = '' }: { platform: Platform; size?: number; className?: string }) {
  switch (platform) {
    case 'youtube':
    case 'shorts':
      return <YouTubeIcon size={size} className={className} />;
    case 'tiktok':
      return <TikTokIcon size={size} className={className} />;
    case 'instagram':
    case 'reels':
      return <InstagramIcon size={size} className={className} />;
    case 'linkedin':
      return <LinkedInIcon size={size} className={className} />;
    case 'medium':
      return <MediumIcon size={size} className={className} />;
  }
}
