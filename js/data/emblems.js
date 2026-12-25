// 10 emblemas históricos e icónicos en paleta medieval de Territoria (pergamino, bronce, lacre y pizarra)
// Soporta tanto SVG vectorial integrado como medallas PNG (`img: "assets/emblems/<id>.png"`).

const BEZEL_OUTER = `
  <circle cx="32" cy="32" r="30.8" fill="#24180f"/>
  <circle cx="32" cy="32" r="29.2" fill="#c59a45"/>
  <circle cx="32" cy="32" r="27.2" fill="none" stroke="#e5bf70" stroke-width="1.1"/>
  <circle cx="32" cy="32" r="25.2" fill="#24180f"/>
  <circle cx="32" cy="3.1" r="1.05" fill="#24180f"/>
  <circle cx="60.9" cy="32" r="1.05" fill="#24180f"/>
  <circle cx="32" cy="60.9" r="1.05" fill="#24180f"/>
  <circle cx="3.1" cy="32" r="1.05" fill="#24180f"/>
`;

export const EMBLEMS = [
  {
    id: "urss",
    name: "URSS",
    desc: "Hoz, martillo y estrella en bronce y lacre",
    svg: `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      ${BEZEL_OUTER}
      <circle cx="32" cy="32" r="23.8" fill="#943026"/>
      <circle cx="32" cy="32" r="20.8" fill="none" stroke="#e5bf70" stroke-opacity="0.35" stroke-width="0.9"/>
      <polygon points="32,10.2 33.2,13.2 36.4,13.3 33.9,15.2 34.8,18.2 32,16.4 29.2,18.2 30.1,15.2 27.6,13.3 30.8,13.2" fill="#e5bf70" stroke="#24180f" stroke-width="0.95" stroke-linejoin="round"/>
      <path d="M42.5 45.5 L23.5 26.5" stroke="#24180f" stroke-width="5.6" stroke-linecap="round"/>
      <path d="M42.5 45.5 L23.5 26.5" stroke="#e5bf70" stroke-width="3.3" stroke-linecap="round"/>
      <polygon points="18.2,28.2 25.8,20.6 29.8,23.4 21.6,31.6" fill="#e5bf70" stroke="#24180f" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M20.2 46 L25.6 40.2" stroke="#24180f" stroke-width="5.8" stroke-linecap="round"/>
      <path d="M20.2 46 L25.6 40.2" stroke="#c59a45" stroke-width="3.4" stroke-linecap="round"/>
      <path d="M24.2 39.6 C34.2 45, 46.8 39, 45.4 27.2 C44.2 20.4, 37.8 17.6, 31.4 19 C36.6 20, 40.8 23.8, 41 29 C41.3 35.8, 33.4 40, 26.2 36.8 Z" fill="#e5bf70" stroke="#24180f" stroke-width="1.4" stroke-linejoin="round"/>
    </svg>`
  },
  {
    id: "napoleon",
    name: "Napoleón",
    desc: "Águila imperial francesa y laureles",
    svg: `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      ${BEZEL_OUTER}
      <circle cx="32" cy="32" r="23.8" fill="#2d455c"/>
      <path d="M21 48 C14.5 43.5, 13.5 34.5, 17 28 M43 48 C49.5 43.5, 50.5 34.5, 47 28" fill="none" stroke="#c59a45" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M32 23.5 L23 18 L13 19.8 L15.8 25.8 L22 28.2 L27.5 28.2 L27.5 33 H36.5 V28.2 H42 L48.2 25.8 L51 19.8 L41 18 Z" fill="#e5bf70" stroke="#24180f" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M29.2 24.5 V16.8 L26.6 16 L29.8 13.4 L33.8 14 L35 17.4 V24.5 Z" fill="#e5bf70" stroke="#24180f" stroke-width="1.35" stroke-linejoin="round"/>
      <line x1="20.5" y1="33.6" x2="43.5" y2="33.6" stroke="#e5bf70" stroke-width="2.3" stroke-linecap="round"/>
      <path d="M25.5 49 V37.2 H28.6 L35.4 44.8 V37.2 H38.5 V49 H35.4 L28.6 41.4 V49 Z" fill="#efe3c6" stroke="#24180f" stroke-width="1.2" stroke-linejoin="round"/>
    </svg>`
  },
  {
    id: "leon",
    name: "León",
    desc: "León heráldico en bronce y pizarra",
    svg: `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      ${BEZEL_OUTER}
      <circle cx="32" cy="32" r="23.8" fill="#252e3a"/>
      <path d="M32 10.5 L37.8 13.8 L44 12.8 L45.8 18.8 L51.2 23.8 L48.2 30.8 L51 37.8 L45.2 42.8 L43.8 49.2 L37.2 48.2 L32 53.2 L26.8 48.2 L20.2 49.2 L18.8 42.8 L13 37.8 L15.8 30.8 L12.8 23.8 L18.2 18.8 L20 12.8 L26.2 13.8 Z" fill="#c59a45" stroke="#24180f" stroke-width="1.55" stroke-linejoin="round"/>
      <path d="M22.2 22 L27 18.8 L32 20.8 L37 18.8 L41.8 22 L42.8 31 L39 39.5 L32 45.5 L25 39.5 L21.2 31 Z" fill="#e5bf70" stroke="#24180f" stroke-width="1.45" stroke-linejoin="round"/>
      <polygon points="24,25.8 29.6,27.8 25.5,29.4" fill="#24180f"/>
      <polygon points="40,25.8 34.4,27.8 38.5,29.4" fill="#24180f"/>
      <polygon points="29,31.8 35,31.8 32,35" fill="#24180f"/>
      <path d="M26.5 37.2 H37.5 L36 43.6 H28 Z" fill="#7d201b" stroke="#24180f" stroke-width="1.3" stroke-linejoin="round"/>
      <polygon points="27.8,37.5 29.3,37.5 28.6,40.3" fill="#efe3c6"/>
      <polygon points="34.7,37.5 36.2,37.5 35.4,40.3" fill="#efe3c6"/>
    </svg>`
  },
  {
    id: "roma",
    name: "Roma",
    desc: "Águila legionaria romana SPQR",
    svg: `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      ${BEZEL_OUTER}
      <circle cx="32" cy="32" r="23.8" fill="#8b2b22"/>
      <path d="M22 48.5 C13.5 43.5, 13 26.5, 21.5 17.5 M42 48.5 C50.5 43.5, 51 26.5, 42.5 17.5" fill="none" stroke="#e5bf70" stroke-width="2.8" stroke-linecap="round" stroke-dasharray="4 1.6"/>
      <path d="M32 26.5 L24 22 L16.5 14.8 L18.8 24 L24.2 29.2 L29 30.2 L28 35.2 H36 L35 30.2 L39.8 29.2 L45.2 24 L47.5 14.8 L40 22 Z" fill="#e5bf70" stroke="#24180f" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M29.5 26.5 V19.2 L32 17 L35.2 18.6 L33.6 20.8 L34.5 26.5 Z" fill="#e5bf70" stroke="#24180f" stroke-width="1.3" stroke-linejoin="round"/>
      <rect x="18" y="36.8" width="28" height="10.2" rx="1.8" fill="#efe3c6" stroke="#24180f" stroke-width="1.4"/>
      <text x="32" y="44.6" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="8.1" fill="#24180f">SPQR</text>
    </svg>`
  },
  {
    id: "cia",
    name: "CIA",
    desc: "Águila americana y escudo listado",
    svg: `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      ${BEZEL_OUTER}
      <circle cx="32" cy="32" r="23.8" fill="#273c52"/>
      <path d="M11.5 22.5 L22 24.8 L27 28.8 H37 L42 24.8 L52.5 22.5 L48.8 30.8 L42 34.8 H22 L15.2 30.8 Z" fill="#c59a45" stroke="#24180f" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M28.6 26.5 V17.2 L32 14.6 L36.6 16.8 L34.4 19.4 L35.4 26.5 Z" fill="#efe3c6" stroke="#24180f" stroke-width="1.35" stroke-linejoin="round"/>
      <path d="M23.5 26.5 H40.5 V36.5 C40.5 43.6, 32 48.8, 32 48.8 C32 48.8, 23.5 43.6, 23.5 36.5 Z" fill="#efe3c6" stroke="#24180f" stroke-width="1.5" stroke-linejoin="round"/>
      <rect x="26.3" y="33" width="2.3" height="11.5" fill="#9e3b30"/>
      <rect x="30.85" y="33" width="2.3" height="14.2" fill="#9e3b30"/>
      <rect x="35.4" y="33" width="2.3" height="11.5" fill="#9e3b30"/>
      <rect x="23.5" y="26.5" width="17" height="6.6" fill="#1e3550" stroke="#24180f" stroke-width="1.2"/>
      <circle cx="27.5" cy="29.8" r="1.05" fill="#e5bf70"/>
      <circle cx="32" cy="29.8" r="1.05" fill="#e5bf70"/>
      <circle cx="36.5" cy="29.8" r="1.05" fill="#e5bf70"/>
    </svg>`
  },
  {
    id: "piratas",
    name: "Piratas",
    desc: "Calavera Jolly Roger y sables cruzados",
    svg: `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      ${BEZEL_OUTER}
      <circle cx="32" cy="32" r="23.8" fill="#25201d"/>
      <path d="M15.5 45.5 L47.5 18.5 M48.5 45.5 L16.5 18.5" stroke="#24180f" stroke-width="5.2" stroke-linecap="round"/>
      <path d="M15.5 45.5 L47.5 18.5 M48.5 45.5 L16.5 18.5" stroke="#dfd0ab" stroke-width="2.7" stroke-linecap="round"/>
      <circle cx="17" cy="44.2" r="3.2" fill="#c59a45" stroke="#24180f" stroke-width="1.3"/>
      <circle cx="47" cy="44.2" r="3.2" fill="#c59a45" stroke="#24180f" stroke-width="1.3"/>
      <path d="M21 26 C21 17.4, 25.5 13.4, 32 13.4 C38.5 13.4, 43 17.4, 43 26 C43 30.6, 40.5 33.2, 38.4 35 V40.2 H25.6 V35 C23.5 33.2, 21 30.6, 21 26 Z" fill="#efe3c6" stroke="#24180f" stroke-width="1.55" stroke-linejoin="round"/>
      <circle cx="27.5" cy="25.8" r="3.1" fill="#24180f"/>
      <circle cx="36.5" cy="25.8" r="3.1" fill="#24180f"/>
      <polygon points="32,29.5 30.2,33.2 33.8,33.2" fill="#24180f"/>
      <line x1="29" y1="35.6" x2="29" y2="40" stroke="#24180f" stroke-width="1.3"/>
      <line x1="32" y1="35.6" x2="32" y2="40" stroke="#24180f" stroke-width="1.3"/>
      <line x1="35" y1="35.6" x2="35" y2="40" stroke="#24180f" stroke-width="1.3"/>
    </svg>`
  },
  {
    id: "esparta",
    name: "Esparta",
    desc: "Casco corintio espartano con cresta carmesí",
    svg: `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      ${BEZEL_OUTER}
      <circle cx="32" cy="32" r="23.8" fill="#e5d4b0"/>
      <path d="M15.5 33.5 C13 21.5, 20.8 11.6, 33.8 12 C41.8 12.2, 47.2 16.2, 48.8 21.8 C42.8 20.2, 37.5 20.4, 32.5 22 C24.8 24.2, 19.8 28.2, 17.8 34.5 Z" fill="#9e3b30" stroke="#24180f" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M18.2 46.5 L21 34.2 C21 24.2, 27 19.6, 35.6 20.6 C42.6 21.4, 46.2 26.2, 46.5 33.2 L45.4 35.6 L37.8 34 L36.4 37.2 L44.4 40.2 L41.8 49.2 L33.5 48.2 L32.4 39.2 L28.4 48.2 Z" fill="#c59a45" stroke="#24180f" stroke-width="1.55" stroke-linejoin="round"/>
      <polygon points="35.4,31.4 44.6,32.8 38,35.3" fill="#24180f"/>
      <path d="M23.5 29 C24.5 23.8, 29.2 21.8, 35.5 22.4" fill="none" stroke="#e5bf70" stroke-width="1.4" stroke-linecap="round"/>
    </svg>`
  },
  {
    id: "templarios",
    name: "Templarios",
    desc: "Cruz carmesí de la Orden del Temple",
    svg: `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      ${BEZEL_OUTER}
      <circle cx="32" cy="32" r="23.8" fill="#efe3c6"/>
      <circle cx="32" cy="32" r="20.6" fill="none" stroke="#b39562" stroke-width="1"/>
      <path d="M24.5 13.5 H39.5 L35.2 28.8 L50.5 24.5 V39.5 L35.2 35.2 L39.5 50.5 H24.5 L28.8 35.2 L13.5 39.5 V24.5 L28.8 28.8 Z" fill="#9e3b30" stroke="#24180f" stroke-width="1.5" stroke-linejoin="round"/>
      <circle cx="32" cy="32" r="3.2" fill="#e5bf70" stroke="#24180f" stroke-width="1.2"/>
    </svg>`
  },
  {
    id: "china",
    name: "China",
    desc: "Dragón imperial en bronce y laca roja",
    svg: `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      ${BEZEL_OUTER}
      <circle cx="32" cy="32" r="23.8" fill="#8d2920"/>
      <circle cx="44.2" cy="23.5" r="3.3" fill="#efe3c6" stroke="#24180f" stroke-width="1.25"/>
      <path d="M20.5 46.5 C15 43, 15.5 34.5, 23.5 31.8 C31.5 29, 39.5 35.2, 39.2 42.5 C39 46.8, 33.8 49, 29.5 46.8" fill="none" stroke="#24180f" stroke-width="7.4" stroke-linecap="round"/>
      <path d="M20.5 46.5 C15 43, 15.5 34.5, 23.5 31.8 C31.5 29, 39.5 35.2, 39.2 42.5 C39 46.8, 33.8 49, 29.5 46.8" fill="none" stroke="#c59a45" stroke-width="4.6" stroke-linecap="round"/>
      <path d="M23.5 31.8 C17.2 27.8, 18.2 18, 28 16.5" fill="none" stroke="#24180f" stroke-width="7.4" stroke-linecap="round"/>
      <path d="M23.5 31.8 C17.2 27.8, 18.2 18, 28 16.5" fill="none" stroke="#e5bf70" stroke-width="4.6" stroke-linecap="round"/>
      <path d="M25.5 14.5 L20.5 11.2 L27.5 13 L35 13.2 L40.2 16.4 L34.8 19.2 L39 22.2 L31.2 22.2 L26.5 19.2 Z" fill="#e5bf70" stroke="#24180f" stroke-width="1.4" stroke-linejoin="round"/>
      <circle cx="33.2" cy="16" r="1.1" fill="#24180f"/>
    </svg>`
  },
  {
    id: "egipto",
    name: "Egipto",
    desc: "Máscara dorada del Faraón",
    svg: `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      ${BEZEL_OUTER}
      <circle cx="32" cy="32" r="23.8" fill="#3a2c1e"/>
      <path d="M32 12 C43 12, 48.8 19, 47.8 30.2 L43.8 47 H36.8 L35.8 38.8 H28.2 L27.2 47 H20.2 L16.2 30.2 C15.2 19, 21 12, 32 12 Z" fill="#e5bf70" stroke="#24180f" stroke-width="1.55" stroke-linejoin="round"/>
      <path d="M18 22 H25.5 M38.5 22 H46 M16.8 27.5 H25.5 M38.5 27.5 H47.2 M18 33 H26.2 M37.8 33 H46 M19.5 38.5 H27 M37 38.5 H44.5 M20.5 43.5 H27.2 M36.8 43.5 H43.5" stroke="#2f506e" stroke-width="2.5" stroke-linecap="butt"/>
      <path d="M32 12 C43 12, 48.8 19, 47.8 30.2 L43.8 47 H36.8 L35.8 38.8 H28.2 L27.2 47 H20.2 L16.2 30.2 C15.2 19, 21 12, 32 12 Z" fill="none" stroke="#24180f" stroke-width="1.55" stroke-linejoin="round"/>
      <path d="M25.5 20.8 H38.5 L37.4 33.4 L32 37.6 L26.6 33.4 Z" fill="#f0cb78" stroke="#24180f" stroke-width="1.4" stroke-linejoin="round"/>
      <circle cx="32" cy="16.2" r="2.2" fill="#9e3b30" stroke="#24180f" stroke-width="1.1"/>
      <line x1="27.8" y1="25.8" x2="30.5" y2="25.8" stroke="#24180f" stroke-width="1.6" stroke-linecap="round"/>
      <line x1="33.5" y1="25.8" x2="36.2" y2="25.8" stroke="#24180f" stroke-width="1.6" stroke-linecap="round"/>
      <line x1="30" y1="33" x2="34" y2="33" stroke="#24180f" stroke-width="1.3" stroke-linecap="round"/>
      <rect x="30.1" y="37.4" width="3.8" height="11.8" rx="1.6" fill="#2f506e" stroke="#24180f" stroke-width="1.3"/>
      <line x1="30.3" y1="41.2" x2="33.7" y2="41.2" stroke="#e5bf70" stroke-width="1.3"/>
      <line x1="30.3" y1="45" x2="33.7" y2="45" stroke="#e5bf70" stroke-width="1.3"/>
    </svg>`
  }
];

const LEGACY_EMBLEM_MAP = {
  otan: "cia",
  corona: "roma",
  oriente: "china",
  condor: "leon",
  milei: "leon",
  laureles: "napoleon",
  onu: "egipto"
};

export function getEmblem(id) {
  const resolved = LEGACY_EMBLEM_MAP[id] || id;
  return EMBLEMS.find((e) => e.id === resolved) || EMBLEMS[0];
}

export function emblemSvgHtml(id, size = 20) {
  const emb = getEmblem(id);
  if (emb.img) {
    return `<span class="emblem-inline" style="width:${size}px;height:${size}px;" title="${emb.name}"><img src="${emb.img}" width="${size}" height="${size}" alt="" class="emblem-img" decoding="async"></span>`;
  }
  const sizedSvg = emb.svg.replace(
    "<svg ",
    `<svg width="${size}" height="${size}" aria-hidden="true" `
  );
  return `<span class="emblem-inline" style="width:${size}px;height:${size}px;" title="${emb.name}">${sizedSvg}</span>`;
}
