import React, { useId } from 'react';

interface BrandLogoProps {
  size?: number;
  variant?: 'primary' | 'subtle';
  className?: string;
}

/**
 * Borderless geometric emblem for Expense Insights:
 * an open precision ledger ring paired with an ascending 45° forecast vector.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 32,
  variant = 'primary',
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const rayGradId = `ei-ray-${uid}`;

  const ringColor = variant === 'subtle' ? '#64748b' : '#0f172a';
  const rayColor = variant === 'subtle' ? '#0f766e' : `url(#${rayGradId})`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {variant !== 'subtle' && (
        <defs>
          <linearGradient id={rayGradId} x1="14" y1="18" x2="27" y2="5" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0f766e" />
            <stop offset="100%" stopColor="#14b8a6" />
          </linearGradient>
        </defs>
      )}

      {/* Open 246° expense ledger ring (leaving upper-right insight quadrant open) */}
      <path
        d="M 24.29 18.98 A 9.5 9.5 0 1 1 13.02 7.71"
        stroke={ringColor}
        strokeWidth="4"
        strokeLinecap="round"
      />

      {/* Ascending forecast vector launching from the ledger core */}
      <circle cx="15" cy="17" r="2.2" fill={rayColor} />
      <path
        d="M 15 17 L 26.25 5.75"
        stroke={rayColor}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M 20.5 5.75 H 26.25 V 11.5"
        stroke={rayColor}
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
