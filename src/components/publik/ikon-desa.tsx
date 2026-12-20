const art = {
  home: <><path fill="#ffdb8b" d="M8 20h24v15H8z"/><path fill="#f28a69" d="M3 21 20 6l17 15z"/><path fill="#7dc5ba" d="M16 35V25h8v10"/><path d="M28 12V6h4v10" fill="#ffd59c"/></>,
  map: <><path d="M3 10 14 6l12 5 11-4v25l-11 4-12-5-11 4z" fill="#b3df96"/><path d="M14 6v25l12 5V11z" fill="#ffe7aa"/><path d="M21 26C5 10 18 4 21 4s16 6 0 22Z" fill="#f7876f"/><circle cx="21" cy="13" r="3" fill="white"/></>,
  book: <><path d="M4 7q10-3 16 3 7-6 16-3v25q-9-2-16 3-6-5-16-3Z" fill="#fff5da"/><path d="M20 10v25M9 14l6 1m-6 5 6 1m-6 5 6 1"/><path d="m25 24 7-19 5 2-7 19-5 4z" fill="#ffba56"/></>,
  letter: <><rect x="3" y="9" width="34" height="24" rx="5" fill="#ffd279"/><path d="m5 12 15 12 15-12" fill="#fff9eb"/><path d="M20 30C6 19 17 15 20 20c4-5 14-1 0 10Z" fill="#ff8e87"/></>,
  chart: <><rect x="4" y="21" width="9" height="14" rx="3" fill="#ff966f"/><rect x="16" y="13" width="9" height="22" rx="3" fill="#ffcf58"/><rect x="28" y="5" width="9" height="30" rx="3" fill="#6cc3a0"/><path d="M5 13 14 5m-7 0h7v7"/></>,
  camera: <><path d="M3 14q0-4 5-4h4l3-5h10l3 5h4q5 0 5 4v16q0 4-5 4H8q-5 0-5-4Z" fill="#f9a597"/><circle cx="20" cy="22" r="9" fill="white"/><circle cx="20" cy="22" r="6" fill="#8ccfda"/><path d="M30 15h2"/></>,
  tree: <><path d="M21 36V21" strokeWidth="5"/><path d="M20 3C11 3 11 11 9 13 0 22 9 31 20 27 36 31 38 19 31 13 31 7 25 3 20 3Z" fill="#97cd84"/><path d="M20 30V14m0 10-6-5m6 2 6-5"/></>,
  people: <><path d="M2 34q0-17 12-17t12 17z" fill="#ffad86"/><circle cx="14" cy="12" r="8" fill="#ffdaab"/><path d="M18 35q1-13 10-13t10 13z" fill="#74c3bd"/><circle cx="28" cy="18" r="7" fill="#ffdaab"/><path d="M11 12v1m6-1v1m8 5v1m6-1v1"/></>,
  folder: <><path d="M4 32V7h12l5 5h14v20z" fill="#ffad77"/><path d="M9 28V15h22v13z" fill="white"/><path d="M4 34 8 20h30l-4 14Z" fill="#ffe18c"/></>,
  kite: <><path d="M14 27q5 11-8 9M8 11l18-8 10 17-22 7Z" fill="#fba699"/><path d="m26 3-12 24 22-7L8 11Z" fill="#ffdb6c"/></>,
  flower: <><path fill="#ffab9b" d="M13 13c-1-14 15-14 14 0 14-1 14 15 0 14 1 14-15 14-14 0-14 1-14-15 0-14Z"/><circle cx="20" cy="20" r="6" fill="#ffe18c"/></>,
  butterfly: <><path d="M20 21C6-9-5 14 10 22 1 32 16 38 20 23 24 38 39 32 30 22 45 14 34-9 20 21Z" fill="#f7a3bf"/><path d="M20 26V15l-4-6m4 6 4-6"/></>,
  moon: <><path fill="#ffe288" d="M22 3a17 17 0 1 0 15 23Q15 30 22 3Z"/><path fill="white" d="m30 6 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/></>,
};

export function IkonDesa({ name, size = 36 }: { name: keyof typeof art; size?: number }) {
  return <svg className="story-icon" aria-hidden="true" width={size} height={size} viewBox="0 0 40 40" stroke="#374e44" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none">{art[name]}</svg>;
}
