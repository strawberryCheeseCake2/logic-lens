const icons = {
  logo: <><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/></>,
  spark: <><path d="M12 2c0 6-3 9-9 10 6 1 9 4 9 10 1-6 4-9 10-10-6-1-9-4-10-10Z"/><path d="M20 2v4m-2-2h4"/></>,
  pencil: <><path d="m4 16-1 5 5-1L20 8l-4-4L4 16Zm10-10 4 4"/><path d="m16 4 2-2 4 4-2 2"/></>,
  image: <><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m3 17 5-4 4 3 4-5 5 5"/></>,
  art: <><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="12" cy="12" r="4"/><path d="M12 6v2m0 8v2m-6-6h2m8 0h2"/></>,
  code: <path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16"/>,
  wind: <><path d="M3 8h13a3 3 0 1 0-3-3M3 12h16a2 2 0 1 1-2 2m-14 2h9a3 3 0 1 1-3 3"/></>,
  orbit: <><circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="10" ry="6" transform="rotate(-38 12 12)"/></>,
  path: <><path d="M4 18c4-14 12 3 16-12"/><circle cx="4" cy="18" r="2"/><circle cx="20" cy="6" r="2"/></>,
  boundary: <><circle cx="12" cy="12" r="7" strokeDasharray="3 3"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/></>,
  play: <path d="m8 5 11 7-11 7Z" fill="currentColor" stroke="none"/>,
  record: <circle cx="12" cy="12" r="5" fill="currentColor" stroke="none"/>,
  stop: <rect x="7" y="7" width="10" height="10" rx="1" fill="currentColor" stroke="none"/>,
  repeat: <><path d="M18 3l3 3-3 3M3 11V9a3 3 0 0 1 3-3h15m-15 9-3 3 3 3m15-8v2a3 3 0 0 1-3 3H3"/></>,
  pause: <path d="M9 5v14m6-14v14" strokeWidth="3"/>,
  compare: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 3v18M7 9v6m10-6v6"/></>,
  history: <><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5l3 2"/></>,
  undo: <><path d="m8 5-5 5 5 5M3 10h11a5 5 0 0 1 0 10h-3"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  chevron: <path d="m9 5 7 7-7 7"/>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5m-18 4 9 5 9-5"/></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></>,
  expand: <path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>,
};

export function Icon({ name, size = 18 }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">{icons[name]}</svg>;
}
