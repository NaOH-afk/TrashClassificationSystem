import React from 'react';

function Icon({ size = 20, className = '', children }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function AdminHubIcon({ size = 20, className = '' }) {
  return (
    <Icon size={size} className={className}>
      <rect x="3" y="3" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.75" />
      <rect x="13" y="3" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.75" />
      <rect x="3" y="13" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.75" />
      <rect x="13" y="13" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.75" />
    </Icon>
  );
}

export function AdminStatsIcon({ size = 20, className = '' }) {
  return (
    <Icon size={size} className={className}>
      <path d="M4 19V5M4 19h16" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      <path d="M8 15v-4M12 15V9M16 15v-6" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </Icon>
  );
}

export function AdminCategoryIcon({ size = 20, className = '' }) {
  return (
    <Icon size={size} className={className}>
      <path d="M4 7h16M4 12h16M4 17h10" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </Icon>
  );
}

export function AdminMajorIcon({ size = 20, className = '' }) {
  return (
    <Icon size={size} className={className}>
      <rect x="4" y="4" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.75" />
      <circle cx="17" cy="7" r="3" stroke="currentColor" strokeWidth="1.75" />
      <path d="M4 16h6v4H4v-4zM14 14h6v6h-6v-6z" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
    </Icon>
  );
}

export function AdminSampleIcon({ size = 20, className = '' }) {
  return (
    <Icon size={size} className={className}>
      <rect x="5" y="3" width="14" height="18" rx="2" stroke="currentColor" strokeWidth="1.75" />
      <path d="M9 8h6M9 12h6M9 16h4" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </Icon>
  );
}

export function AdminModelIcon({ size = 20, className = '' }) {
  return (
    <Icon size={size} className={className}>
      <path
        d="M12 3L4 7v10l8 4 8-4V7l-8-4z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path d="M12 12l8-4M12 12v9M12 12L4 8" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
    </Icon>
  );
}
