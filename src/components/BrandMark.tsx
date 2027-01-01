import { useState } from 'react';
import { Shield } from 'lucide-react';
import { BrandingConfig } from '../types';

interface BrandMarkProps {
  branding: BrandingConfig;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showTagline?: boolean;
  showName?: boolean;
  className?: string;
}

const sizeMap = {
  sm: 'w-9 h-9 rounded-lg',
  md: 'w-12 h-12 rounded-xl',
  lg: 'w-20 h-20 rounded-2xl',
  xl: 'w-28 h-28 rounded-2xl',
};

export function BrandMark({
  branding,
  size = 'md',
  showTagline = false,
  showName = false,
  className = '',
}: BrandMarkProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className={`flex items-center gap-3 min-w-0 ${className}`}>
      <div
        className={`${sizeMap[size]} shrink-0 overflow-hidden border border-[#D4AF37]/50 bg-[#FAF6EE] flex items-center justify-center`}
      >
        {!imgFailed && branding.logoDataUrl ? (
          <img
            src={branding.logoDataUrl}
            alt={branding.shopName}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-[#0E295B] flex items-center justify-center text-[#F3D27A]">
            <Shield className="w-1/2 h-1/2" />
          </div>
        )}
      </div>
      {showName && (
        <div className="min-w-0">
          <div className="font-display font-bold text-[#F3D27A] tracking-wide truncate text-base sm:text-lg leading-tight">
            {branding.shopName}
          </div>
          {showTagline && branding.tagline && (
            <div className="text-xs text-[#CBD5E1] italic truncate mt-0.5">
              {branding.tagline}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
