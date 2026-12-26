import React from 'react';
import '@fontsource/hind-siliguri/bengali-500.css';
import '@fontsource/hind-siliguri/bengali-700.css';
import '@fontsource/hind-siliguri/latin-500.css';
import '@fontsource/hind-siliguri/latin-700.css';
import icons from './icons.json';

export const FONT = "'Hind Siliguri', sans-serif";
export const C = {green: '#0E4A36', cream: '#FFF4DC', turmeric: '#F4B02A', chili: '#CF3A24', ink: '#1C2B25', white: '#FFFFFF'};

// প্রতিটি দৃশ্যের রঙ; পাশাপাশি দুটো দৃশ্য যেন এক রঙের না হয়
export const SKINS = {
  chili: {bg: C.chili, fg: C.white, accent: C.turmeric, trim: '#A92B18'},
  green: {bg: C.green, fg: C.cream, accent: C.turmeric, trim: '#08382A'},
  cream: {bg: C.cream, fg: C.ink, accent: C.chili, trim: C.turmeric},
  turmeric: {bg: C.turmeric, fg: C.ink, accent: C.chili, trim: C.chili},
};

// ছাপা কাগজে মোড়ানো পরোটা: চ্যানেলের নিজস্ব আঁকা ছবি
const paperParota = `<ellipse cx="16" cy="27.5" rx="12" ry="2" fill="#0002"/><circle cx="16" cy="12" r="9.5" fill="#E8B25E"/><circle cx="16" cy="12" r="8.3" fill="#F3CB82"/><g fill="#C07A2B"><ellipse cx="12" cy="8" rx="2" ry="1.2"/><ellipse cx="19" cy="7" rx="1.6" ry="1"/><ellipse cx="20.5" cy="11.5" rx="1.3" ry=".9"/><ellipse cx="14" cy="12" rx="1.5" ry=".9"/></g><path d="M3 13l13 4 13-4-4 14.5H7z" fill="#ECE7DB"/><path d="M3 13l13 4-3 10.500H7z" fill="#DAD3C3"/><g stroke="#55524B" stroke-width=".7" stroke-linecap="round"><path d="M17.500 19.500l8-2.300M17.300 21.500l7.600-2.100M17 23.500l7.200-1.900M16.700 25.500l6.800-1.600M6.500 17l6.500 2M7 19.500l5.500 1.700M7.500 22l4.700 1.400"/></g><path d="M23 14.900l3.800-1.100-.6 2.100-3.700 1z" fill="#55524B"/><path d="M19 26.500c0 1 1 1.700 1 2.500a1 1 0 0 1-2 0c0-.8 1-1.500 1-2.500z" fill="#33302B"/>`;
export const ICONS = {...icons, 'paper-parota': paperParota};

export const Icon = ({name, size}) => (
  <svg width={size} height={size} viewBox="0 0 32 32" dangerouslySetInnerHTML={{__html: ICONS[name] || ICONS['magnifying-glass-tilted-left']}} />
);

export const Plate = ({name, size, ring = C.turmeric}) => (
  <div style={{width: size, height: size, borderRadius: '50%', background: '#fff', border: `${size * 0.035}px solid ${ring}`, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0}}>
    <div style={{width: '82%', height: '82%', borderRadius: '50%', background: '#F3EFE6', display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
      <Icon name={name} size={size * 0.56} />
    </div>
  </div>
);

// রিকশার হুডের মতো ঝালর
export const Trim = ({color, flip, width = 1080}) => {
  const w = 90, n = Math.ceil(width / w);
  return (
    <svg width={width} height={64} style={{position: 'absolute', left: 0, [flip ? 'bottom' : 'top']: 0, transform: flip ? 'scaleY(-1)' : 'none'}}>
      <rect width={width} height={22} fill={color} />
      {[...Array(n)].map((_, i) => <g key={i}><circle cx={i * w + w / 2} cy={22} r={w / 2 - 4} fill={color} /><circle cx={i * w + w / 2} cy={34} r={8} fill="#fff" opacity={0.85} /></g>)}
    </svg>
  );
};
