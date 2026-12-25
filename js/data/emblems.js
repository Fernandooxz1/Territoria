// 8 emblemas históricos/estratégicos vectoriales (sin simbología nazi/fascista)

export const EMBLEMS = [
  {
    id: "urss",
    name: "URSS",
    desc: "Estrella roja y hoz y martillo",
    svg: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
      <circle cx="16" cy="16" r="14.5" fill="#991b1b" stroke="#facc15" stroke-width="1.8"/>
      <polygon points="16,4 18.6,11.2 26.2,11.2 20,15.6 22.4,23 16,18.4 9.6,23 12,15.6 5.8,11.2 13.4,11.2" fill="#dc2626" stroke="#fde047" stroke-width="1.1"/>
      <path d="M12.5 22.5 L20.5 14.5 M18.5 12.5 L22.5 16.5" stroke="#fde047" stroke-width="2" stroke-linecap="round"/>
      <path d="M13 18.5 C10 15.5, 11.5 10.5, 16.5 10 C19 9.8, 20.5 11.2, 20 13" fill="none" stroke="#fde047" stroke-width="2" stroke-linecap="round"/>
    </svg>`
  },
  {
    id: "cia",
    name: "Águila Occidental",
    desc: "Escudo y águila estratégica",
    svg: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
      <circle cx="16" cy="16" r="14.5" fill="#172554" stroke="#e5bf70" stroke-width="1.8"/>
      <path d="M7 12 L14 14 L16 8 L18 14 L25 12 L21 18 L16 17 L11 18 Z" fill="#f8fafc"/>
      <path d="M12 17 H20 V21 C20 24.2 16 26.5 16 26.5 C16 26.5 12 24.2 12 21 Z" fill="#b91c1c" stroke="#fde047" stroke-width="1"/>
      <circle cx="16" cy="21" r="1.8" fill="#fde047"/>
    </svg>`
  },
  {
    id: "otan",
    name: "Alianza Atlántica",
    desc: "Rosa náutica de cuatro puntas",
    svg: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
      <circle cx="16" cy="16" r="14.5" fill="#1e3a8a" stroke="#dbeafe" stroke-width="1.8"/>
      <circle cx="16" cy="16" r="9.5" fill="none" stroke="#93c5fd" stroke-width="1.2" stroke-dasharray="3 2"/>
      <polygon points="16,4.5 18.7,13.3 27.5,16 18.7,18.7 16,27.5 13.3,18.7 4.5,16 13.3,13.3" fill="#ffffff"/>
      <circle cx="16" cy="16" r="2.2" fill="#1e3a8a"/>
    </svg>`
  },
  {
    id: "corona",
    name: "Corona Imperial",
    desc: "Corona dorada y escarapela",
    svg: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
      <circle cx="16" cy="16" r="14.5" fill="#1e293b" stroke="#e5bf70" stroke-width="1.8"/>
      <circle cx="16" cy="21" r="4.5" fill="#1d4ed8" stroke="#f8fafc" stroke-width="1.4"/>
      <circle cx="16" cy="21" r="1.9" fill="#dc2626"/>
      <path d="M8 15 L10.5 9 L14 13 L16 7.5 L18 13 L21.5 9 L24 15 Z" fill="#eab308" stroke="#fef08a" stroke-width="0.9" stroke-linejoin="round"/>
      <rect x="8.5" y="14.8" width="15" height="2.4" rx="1" fill="#ca8a04"/>
    </svg>`
  },
  {
    id: "oriente",
    name: "Sol de Oriente",
    desc: "Emblema solar dorado y bermellón",
    svg: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
      <circle cx="16" cy="16" r="14.5" fill="#7c2d12" stroke="#fcd34d" stroke-width="1.8"/>
      <g stroke="#fde047" stroke-width="2" stroke-linecap="round">
        <line x1="16" y1="5" x2="16" y2="27"/>
        <line x1="5" y1="16" x2="27" y2="16"/>
        <line x1="8.2" y1="8.2" x2="23.8" y2="23.8"/>
        <line x1="23.8" y1="8.2" x2="8.2" y2="23.8"/>
      </g>
      <circle cx="16" cy="16" r="6" fill="#dc2626" stroke="#fde047" stroke-width="1.5"/>
    </svg>`
  },
  {
    id: "condor",
    name: "Cóndor Andino",
    desc: "Legión del Sur",
    svg: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
      <circle cx="16" cy="16" r="14.5" fill="#14532d" stroke="#e5bf70" stroke-width="1.8"/>
      <path d="M5 23 L12 14 L16 18 L20 13 L27 23 Z" fill="#334155" stroke="#cbd5e1" stroke-width="1"/>
      <path d="M6.5 11.5 Q12 8 16 12 Q20 8 25.5 11.5 L21.5 15 L16 13.5 L10.5 15 Z" fill="#fef3c7"/>
      <circle cx="16" cy="10.2" r="1.6" fill="#facc15"/>
    </svg>`
  },
  {
    id: "laureles",
    name: "Guardia Republicana",
    desc: "Laureles dorados y escudo",
    svg: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
      <circle cx="16" cy="16" r="14.5" fill="#3b0764" stroke="#e5bf70" stroke-width="1.8"/>
      <path d="M10 23 C6.5 19, 6.5 12, 11 8.5 M22 23 C25.5 19, 25.5 12, 21 8.5" fill="none" stroke="#facc15" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M11.5 10 H20.5 V17 C20.5 21.5 16 24.5 16 24.5 C16 24.5 11.5 21.5 11.5 17 Z" fill="#eab308" stroke="#fef9c3" stroke-width="1"/>
      <polygon points="16,12 17.2,15.5 20.5,15.5 17.8,17.5 18.8,20.8 16,18.8 13.2,20.8 14.2,17.5 11.5,15.5 14.8,15.5" fill="#3b0764"/>
    </svg>`
  },
  {
    id: "onu",
    name: "Cascos Azules",
    desc: "Globo terráqueo y olivos",
    svg: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
      <circle cx="16" cy="16" r="14.5" fill="#0369a1" stroke="#e0f2fe" stroke-width="1.8"/>
      <circle cx="16" cy="15" r="7" fill="none" stroke="#ffffff" stroke-width="1.3"/>
      <ellipse cx="16" cy="15" rx="3.4" ry="7" fill="none" stroke="#ffffff" stroke-width="1.1"/>
      <line x1="9" y1="15" x2="23" y2="15" stroke="#ffffff" stroke-width="1.1"/>
      <path d="M8 22 Q16 27 24 22" fill="none" stroke="#bbf7d0" stroke-width="2" stroke-linecap="round"/>
    </svg>`
  }
];

export function getEmblem(id) {
  return EMBLEMS.find((e) => e.id === id) || EMBLEMS[0];
}

export function emblemSvgHtml(id, size = 20) {
  const emb = getEmblem(id);
  const sizedSvg = emb.svg.replace(
    "<svg ",
    `<svg width="${size}" height="${size}" aria-hidden="true" `
  );
  return `<span class="emblem-inline" style="width:${size}px;height:${size}px;" title="${emb.name}">${sizedSvg}</span>`;
}
