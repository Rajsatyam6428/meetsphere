import React from 'react';

interface MeetSphereLogoProps {
  dark?: boolean;
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

export const MeetSphereLogo: React.FC<MeetSphereLogoProps> = ({
  size = 'md',
  showTagline = false,
}) => {
  const iconSize = size === 'sm' ? 28 : size === 'lg' ? 40 : 34;
  const textClass =
    size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-[21px]';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <circle cx="18" cy="18" r="17" fill="url(#msTealGrad)" />
        <polygon points="14.2,11.8 25.2,18 14.2,24.2" fill="#161B21" />
        <defs>
          <linearGradient id="msTealGrad" x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop stopColor="#4AF5E8" />
            <stop offset="1" stopColor="#15E8D8" />
          </linearGradient>
        </defs>
      </svg>
      <div className="flex flex-col leading-none">
        <span className={`font-display font-semibold tracking-tight ${textClass} text-white`}>
          Meet<span className="text-[#15E8D8]">Sphere</span>
        </span>
        {showTagline && (
          <span className="text-[11px] mt-0.5 tracking-wide text-[#8A96A3]">
            Bring Everyone Together
          </span>
        )}
      </div>
    </div>
  );
};
