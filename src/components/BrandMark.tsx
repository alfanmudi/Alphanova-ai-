import { useState } from 'react';

interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'icon' | 'transparent';
  className?: string;
}

const APP_ICON_SRC = '/alphanova-brandmark.webp';
const TRANSPARENT_LOGO_SRC = '/alphanova-logo-transparent.png';

export function BrandMark({ size = 'md', variant = 'icon', className = '' }: BrandMarkProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const isTransparent = variant === 'transparent';

  const dimensions =
    size === 'sm'
      ? isTransparent
        ? 'h-8 w-8'
        : 'h-8 w-8 rounded-[9px]'
      : size === 'lg'
        ? isTransparent
          ? 'h-16 w-16'
          : 'h-14 w-14 rounded-2xl'
        : isTransparent
          ? 'h-10 w-10'
          : 'h-10 w-10 rounded-xl';

  if (imgFailed) {
    return (
      <div
        className={`${dimensions} ${
          isTransparent ? 'bg-transparent' : 'bg-[#0B1430] border border-white/15'
        } flex items-center justify-center shrink-0 ${className}`.trim()}
        aria-hidden="true"
      >
        <svg viewBox="0 0 64 64" className="w-[78%] h-[78%]" fill="none">
          <defs>
            <linearGradient id="anFallbackGrad" x1="8" y1="56" x2="56" y2="8" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#8B5CF6" />
              <stop offset="35%" stopColor="#3978F6" />
              <stop offset="70%" stopColor="#22D3EE" />
              <stop offset="100%" stopColor="#19BFA5" />
            </linearGradient>
            <linearGradient id="anFallbackGold" x1="22" y1="22" x2="42" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="55%" stopColor="#FDE047" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          <path
            d="M32 6L9 56h10.5l4.2-10h16.6l4.2 10H55L32 6zm0 17.5L37.4 37H26.6L32 23.5z"
            fill="url(#anFallbackGrad)"
          />
          <path
            d="M32 20l2.8 9.2L44 32l-9.2 2.8L32 44l-2.8-9.2L20 32l9.2-2.8L32 20z"
            fill="url(#anFallbackGold)"
          />
        </svg>
      </div>
    );
  }

  return (
    <img
      src={isTransparent ? TRANSPARENT_LOGO_SRC : APP_ICON_SRC}
      alt="ALPHANOVA AI logo"
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${dimensions} ${
        isTransparent
          ? 'object-contain bg-transparent'
          : 'object-cover bg-[#0B1430] ring-1 ring-white/15 shadow-sm'
      } shrink-0 ${className}`.trim()}
    />
  );
}
