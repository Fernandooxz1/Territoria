export const PLAYER_COLORS = [
  { name: "Carmesí",  hex: "#a84438", text: "#faf3e3" },
  { name: "Pizarra",  hex: "#4e6d85", text: "#faf3e3" },
  { name: "Musgo",    hex: "#647c4a", text: "#faf3e3" },
  { name: "Ocre",     hex: "#c59a45", text: "#23170d" },
  { name: "Ciruela",  hex: "#72506b", text: "#faf3e3" },
  { name: "Hierro",   hex: "#4c5259", text: "#faf3e3" }
];

export const CONTINENTS = {
  "América del Norte": { bonus: 5, coastStroke: "#8b6333", labelColor: "#2a190c", labelX: 112, labelY: 36 },
  "América del Sur":   { bonus: 3, coastStroke: "#53693b", labelColor: "#2a190c", labelX: 306, labelY: 632 },
  "Europa":            { bonus: 5, coastStroke: "#486075", labelColor: "#2a190c", labelX: 492, labelY: 36 },
  "África":            { bonus: 3, coastStroke: "#9c6230", labelColor: "#2a190c", labelX: 412, labelY: 562 },
  "Asia":              { bonus: 7, coastStroke: "#8f3b31", labelColor: "#2a190c", labelX: 846, labelY: 36 },
  "Oceanía":           { bonus: 2, coastStroke: "#684962", labelColor: "#2a190c", labelX: 840, labelY: 638 }
};

export const COUNTRIES_DATA = [
  // América del Norte (bordes oceánicos extendidos para recorte exacto con assets/map-landmask.png; fronteras internas compartidas sin huecos)
  ["Alaska",      "América del Norte",  72, 114, "M 10 170 L 10 46 L 116 46 L 104 162 L 85 170 Z"],
  ["Yukón",       "América del Norte", 150, 116, "M 104 162 L 116 46 L 196 42 L 188 152 L 146 162 Z"],
  ["Canadá",      "América del Norte", 224, 134, "M 188 152 L 196 42 L 288 30 L 282 92 L 272 162 L 244 174 L 194 170 Z"],
  ["Terranova",   "América del Norte", 286, 180, "M 244 174 L 272 162 L 294 154 L 358 154 L 358 212 L 310 224 L 278 214 L 254 198 Z"],
  ["Labrador",    "América del Norte", 304, 134, "M 272 162 L 282 92 L 288 30 L 322 30 L 348 100 L 352 154 L 294 154 Z"],
  ["Groenlandia", "América del Norte", 394,  80, "M 326 42 L 470 34 L 468 95 L 385 152 L 356 142 L 348 92 Z"],
  ["Oregón",      "América del Norte", 142, 196, "M 70 218 L 70 172 L 104 162 L 146 162 L 188 152 L 194 170 L 188 224 L 138 226 Z"],
  ["Nueva York",  "América del Norte", 224, 222, "M 188 224 L 194 170 L 244 174 L 254 198 L 278 214 L 310 224 L 276 294 L 224 296 L 200 295 L 186 282 L 190 256 Z"],
  ["California",  "América del Norte", 142, 252, "M 70 218 L 138 226 L 188 224 L 190 256 L 186 282 L 144 278 L 90 270 L 70 256 Z"],
  ["México",      "América del Norte", 150, 314, "M 90 270 L 144 278 L 186 282 L 200 295 L 295 296 L 295 336 L 224 344 L 204 358 L 188 368 L 155 375 L 80 320 Z"],
  // América del Sur
  ["Colombia",    "América del Sur",   232, 398, "M 155 375 L 188 368 L 204 358 L 224 344 L 308 354 L 296 390 L 284 394 L 270 426 L 232 434 L 192 422 L 135 425 L 135 385 Z"],
  ["Perú",        "América del Sur",   220, 476, "M 135 425 L 192 422 L 232 434 L 250 468 L 254 514 L 222 520 L 200 508 L 165 508 L 165 450 Z"],
  ["Brasil",      "América del Sur",   300, 472, "M 232 434 L 270 426 L 284 394 L 296 390 L 395 410 L 395 520 L 342 548 L 312 542 L 278 540 L 254 514 L 250 468 Z"],
  ["Uruguay",     "América del Sur",   296, 564, "M 278 540 L 312 542 L 342 548 L 342 592 L 302 602 L 274 584 Z"],
  ["Argentina",   "América del Sur",   250, 606, "M 222 520 L 254 514 L 278 540 L 274 584 L 302 602 L 312 688 L 234 688 L 230 668 L 220 618 L 222 566 Z"],
  ["Chile",       "América del Sur",   210, 592, "M 165 508 L 200 508 L 222 520 L 222 566 L 220 618 L 230 668 L 234 688 L 172 688 Z"],
  // Europa
  ["Islandia",     "Europa", 484,  90, "M 448 68 L 522 68 L 522 114 L 448 114 Z"],
  ["Gran Bretaña", "Europa", 474, 174, "M 434 126 L 522 126 L 522 212 L 434 212 Z"],
  ["Suecia",       "Europa", 594, 114, "M 530 154 L 530 46 L 648 46 L 650 112 L 644 154 L 594 162 Z"],
  ["España",       "Europa", 486, 286, "M 440 262 L 476 262 L 514 266 L 534 274 L 534 323 L 440 323 Z"],
  ["Francia",      "Europa", 522, 238, "M 458 214 L 516 214 L 548 186 L 550 208 L 556 242 L 562 242 L 556 266 L 550 282 L 534 274 L 514 266 L 476 262 Z"],
  ["Alemania",     "Europa", 584, 204, "M 548 186 L 546 158 L 594 162 L 618 166 L 616 180 L 614 234 L 592 242 L 562 242 L 556 242 L 550 208 Z"],
  ["Italia",       "Europa", 584, 272, "M 550 282 L 556 266 L 562 242 L 592 242 L 614 234 L 606 256 L 624 296 L 616 322 L 552 322 Z"],
  ["Polonia",      "Europa", 648, 212, "M 614 234 L 616 180 L 618 166 L 644 154 L 650 172 L 680 194 L 684 232 L 678 260 L 662 280 L 664 316 L 624 296 L 606 256 Z"],
  ["Rusia",        "Europa", 720, 146, "M 644 154 L 650 112 L 648 46 L 792 30 L 790 88 L 786 160 L 786 188 L 786 228 L 748 234 L 684 232 L 680 194 L 650 172 Z"],
  // África
  ["Sahara",     "África", 526, 398, "M 435 325 L 598 325 L 598 346 L 600 430 L 600 444 L 596 464 L 544 464 L 540 480 L 435 468 Z"],
  ["Egipto",     "África", 632, 394, "M 598 325 L 662 325 L 662 350 L 678 368 L 672 376 L 696 436 L 660 446 L 600 444 L 600 430 L 598 346 Z"],
  ["Etiopía",    "África", 650, 488, "M 596 464 L 600 444 L 660 446 L 696 436 L 728 450 L 724 498 L 682 538 L 660 536 L 612 530 Z"],
  ["Zaire",      "África", 574, 506, "M 540 480 L 544 464 L 596 464 L 612 530 L 562 552 L 530 564 L 526 480 Z"],
  ["Sudáfrica",  "África", 610, 588, "M 530 564 L 562 552 L 612 530 L 660 536 L 682 538 L 676 662 L 540 662 Z"],
  ["Madagascar", "África", 708, 552, "M 682 500 L 740 500 L 740 602 L 682 602 Z"],
  // Asia
  ["Turquía",   "Asia",  710, 276, "M 662 280 L 678 260 L 684 232 L 748 234 L 762 280 L 746 298 L 730 300 L 698 300 L 666 306 Z"],
  ["Israel",    "Asia",  696, 326, "M 666 306 L 698 300 L 730 300 L 716 342 L 680 368 L 678 368 L 662 350 L 662 325 Z"],
  ["Arabia",    "Asia",  752, 362, "M 680 368 L 716 342 L 730 300 L 746 298 L 774 316 L 825 358 L 815 436 L 702 434 L 676 376 Z"],
  ["Irán",      "Asia",  806, 294, "M 746 298 L 762 280 L 748 234 L 786 228 L 842 252 L 880 246 L 886 264 L 854 296 L 886 310 L 850 328 L 844 376 L 825 358 L 774 316 Z"],
  ["Aral",      "Asia",  830, 206, "M 786 160 L 866 156 L 894 196 L 880 246 L 842 252 L 786 228 L 786 188 Z"],
  ["Tartaria",  "Asia",  848, 118, "M 786 160 L 790 88 L 792 30 L 904 30 L 900 80 L 900 156 L 866 156 Z"],
  ["Taimir",    "Asia",  942, 112, "M 900 156 L 900 80 L 904 30 L 1012 50 L 1000 98 L 990 148 Z"],
  ["Siberia",   "Asia",  952, 184, "M 866 156 L 900 156 L 990 148 L 1022 150 L 1016 214 L 996 220 L 950 218 L 894 196 Z"],
  ["Kamchatka", "Asia", 1070, 148, "M 990 148 L 1000 98 L 1012 50 L 1182 78 L 1176 204 L 1120 218 L 1084 218 L 1054 202 L 1016 214 L 1022 150 Z"],
  ["Mongolia",  "Asia",  938, 238, "M 880 246 L 894 196 L 950 218 L 996 220 L 988 264 L 886 264 Z"],
  ["Gobi",      "Asia",  936, 286, "M 854 296 L 886 264 L 988 264 L 980 310 L 926 315 L 886 310 Z"],
  ["China",     "Asia", 1028, 294, "M 926 315 L 980 310 L 988 264 L 996 220 L 1016 214 L 1054 202 L 1084 218 L 1094 218 L 1092 286 L 1082 356 L 1040 368 L 1016 362 L 980 342 L 952 318 Z"],
  ["Japón",     "Asia", 1118, 258, "M 1092 218 L 1160 218 L 1160 315 L 1092 315 Z"],
  ["India",     "Asia",  898, 368, "M 844 376 L 850 328 L 886 310 L 926 315 L 952 318 L 946 366 L 946 440 L 860 452 Z"],
  ["Malasia",   "Asia",  990, 392, "M 946 420 L 946 366 L 952 318 L 980 342 L 1016 362 L 1040 368 L 1098 358 L 1102 440 L 1062 436 L 1020 436 L 1012 456 L 985 438 L 965 425 Z"],
  // Oceanía
  ["Sumatra",   "Oceanía",  986, 474, "M 948 488 L 950 428 L 982 438 L 1012 458 L 1014 504 L 998 514 Z"],
  ["Borneo",    "Oceanía", 1042, 468, "M 1012 456 L 1020 436 L 1096 438 L 1096 504 L 1014 504 Z"],
  ["Java",      "Oceanía", 1096, 512, "M 1002 504 L 1096 504 L 1096 472 L 1180 472 L 1180 534 L 1002 534 Z"],
  ["Australia", "Oceanía", 1060, 606, "M 955 535 L 1168 535 L 1168 688 L 955 688 Z"]
];

export const SEA_EDGES = [
  { from: "Labrador",      to: "Groenlandia",   d: "M 332 108 Q 348 94 362 96" },
  { from: "Nueva York",    to: "Groenlandia",   d: "M 276 206 Q 362 192 384 122" },
  { from: "Groenlandia",   to: "Islandia",      d: "M 436 86 Q 448 86 462 88" },
  { from: "Islandia",      to: "Gran Bretaña",  d: "M 482 106 Q 480 122 478 136" },
  { from: "Islandia",      to: "Suecia",        d: "M 510 88 Q 532 84 556 92" },
  { from: "Gran Bretaña",  to: "España",        d: "M 468 208 Q 452 238 468 264" },
  { from: "Gran Bretaña",  to: "Alemania",      d: "M 502 174 Q 528 176 558 184" },
  { from: "España",        to: "Sahara",        d: "M 486 312 Q 492 324 502 334" },
  { from: "Brasil",        to: "Sahara",        d: "M 366 446 Q 412 424 456 418" },
  { from: "Polonia",       to: "Egipto",        d: "M 648 262 Q 642 304 640 344" },
  { from: "Egipto",        to: "Turquía",       d: "M 664 348 Q 680 322 692 296" },
  { from: "Egipto",        to: "Madagascar",    d: "M 676 426 Q 748 466 720 520" },
  { from: "Zaire",         to: "Madagascar",    d: "M 584 550 Q 644 656 702 586" },
  { from: "Kamchatka",     to: "Japón",         d: "M 1110 198 Q 1122 208 1124 218" },
  { from: "China",         to: "Japón",         d: "M 1076 264 Q 1086 264 1094 264" },
  { from: "India",         to: "Sumatra",       d: "M 922 426 Q 946 446 962 468" },
  { from: "Malasia",       to: "Borneo",        d: "M 1018 424 Q 1034 440 1044 454" },
  { from: "Sumatra",       to: "Australia",     d: "M 998 514 Q 1006 534 1014 550" },
  { from: "Borneo",        to: "Australia",     d: "M 1058 504 Q 1062 528 1064 552" },
  { from: "Java",          to: "Australia",     d: "M 1114 532 Q 1110 546 1106 556" }
];

export const SEA_ROUTES = SEA_EDGES.map((e) => e.d);

export const WRAP_ROUTES = [
  { from: "Alaska",    to: "Kamchatka", d: "M 36 102 L 14 102",        label: "← Kamchatka", tx: 16,   ty: 90,  anchor: "start" },
  { from: "Kamchatka", to: "Alaska",    d: "M 1136 116 L 1186 116",   label: "Alaska →",    tx: 1184, ty: 104, anchor: "end" },
  { from: "Chile",     to: "Australia", d: "M 196 548 L 140 548",     label: "← Australia", tx: 138,  ty: 538, anchor: "end" },
  { from: "Australia", to: "Chile",     d: "M 1136 608 L 1186 608",   label: "Chile →",     tx: 1184, ty: 598, anchor: "end" }
];

const SEA_EDGE_KEYS = new Set([
  ...SEA_EDGES.flatMap((e) => [`${e.from}|${e.to}`, `${e.to}|${e.from}`]),
  "Alaska|Kamchatka", "Kamchatka|Alaska",
  "Chile|Australia", "Australia|Chile"
]);

export function isSeaEdge(a, b) {
  return SEA_EDGE_KEYS.has(`${a}|${b}`);
}

export const RAW_BORDERS = {
  "Argentina": ["Chile", "Uruguay", "Brasil", "Perú"],
  "Chile": ["Perú", "Australia"],
  "Uruguay": ["Brasil"],
  "Brasil": ["Perú", "Colombia", "Sahara"],
  "Perú": ["Colombia"],
  "Colombia": ["México"],
  "México": ["California"],
  "California": ["Oregón", "Nueva York"],
  "Oregón": ["Nueva York", "Canadá", "Yukón"],
  "Alaska": ["Yukón", "Kamchatka"],
  "Yukón": ["Canadá"],
  "Canadá": ["Nueva York", "Terranova", "Labrador"],
  "Nueva York": ["Terranova", "Groenlandia"],
  "Terranova": ["Labrador"],
  "Labrador": ["Groenlandia"],
  "Groenlandia": ["Islandia"],
  "Islandia": ["Gran Bretaña", "Suecia"],
  "Gran Bretaña": ["España", "Alemania"],
  "Suecia": ["Rusia"],
  "España": ["Francia", "Sahara"],
  "Francia": ["Alemania", "Italia"],
  "Alemania": ["Italia", "Polonia"],
  "Italia": ["Polonia"],
  "Polonia": ["Rusia", "Turquía", "Egipto"],
  "Rusia": ["Turquía", "Irán", "Aral", "Tartaria"],
  "Sahara": ["Egipto", "Etiopía", "Zaire"],
  "Egipto": ["Etiopía", "Madagascar", "Turquía", "Israel"],
  "Etiopía": ["Zaire", "Sudáfrica"],
  "Zaire": ["Sudáfrica", "Madagascar"],
  "Turquía": ["Israel", "Arabia", "Irán"],
  "Israel": ["Arabia"],
  "Irán": ["Arabia", "Aral", "Mongolia", "India", "Gobi"],
  "Aral": ["Mongolia", "Siberia", "Tartaria"],
  "Tartaria": ["Siberia", "Taimir"],
  "Taimir": ["Siberia", "Kamchatka"],
  "Siberia": ["Kamchatka", "Mongolia", "China"],
  "Mongolia": ["China", "Gobi"],
  "Gobi": ["China", "India"],
  "Kamchatka": ["China", "Japón"],
  "Japón": ["China"],
  "China": ["India", "Malasia"],
  "India": ["Malasia", "Sumatra"],
  "Malasia": ["Borneo"],
  "Sumatra": ["Australia"],
  "Borneo": ["Australia"],
  "Java": ["Australia"]
};

// Construir mapa de países y adyacencia simétrica
export const COUNTRIES = {};
export const COUNTRY_NAMES = [];
for (const [name, continent, x, y, path] of COUNTRIES_DATA) {
  COUNTRIES[name] = { name, continent, x, y, path, neighbors: [] };
  COUNTRY_NAMES.push(name);
}

const adjSets = {};
for (const name of COUNTRY_NAMES) adjSets[name] = new Set();

for (const [a, list] of Object.entries(RAW_BORDERS)) {
  console.assert(Boolean(COUNTRIES[a]), `País desconocido en RAW_BORDERS: ${a}`);
  for (const b of list) {
    console.assert(Boolean(COUNTRIES[b]), `Vecino desconocido en RAW_BORDERS: ${a} -> ${b}`);
    if (COUNTRIES[a] && COUNTRIES[b] && a !== b) {
      adjSets[a].add(b);
      adjSets[b].add(a);
    }
  }
}
for (const name of COUNTRY_NAMES) {
  COUNTRIES[name].neighbors = Array.from(adjSets[name]);
}

// Validaciones al cargar
console.assert(COUNTRY_NAMES.length === 50, `Se esperaban 50 países, hay ${COUNTRY_NAMES.length}`);
for (const name of COUNTRY_NAMES) {
  console.assert(COUNTRIES[name].neighbors.length >= 1, `${name} no tiene vecinos`);
  for (const nb of COUNTRIES[name].neighbors) {
    console.assert(Boolean(COUNTRIES[nb]), `Vecino inexistente: ${nb}`);
    console.assert(COUNTRIES[nb].neighbors.includes(name), `Adyacencia asimétrica: ${name} <-> ${nb}`);
  }
}

// Países sin salida al mar (no pueden ser Puerto)
export const INLAND_COUNTRIES = new Set(["Aral", "Siberia", "Mongolia", "Gobi"]);

export function isCoastal(name) {
  return Boolean(COUNTRIES[name]) && !INLAND_COUNTRIES.has(name);
}

export const BORDER_PAIRS = [];
for (let i = 0; i < COUNTRY_NAMES.length; i++) {
  const a = COUNTRY_NAMES[i];
  for (const b of COUNTRIES[a].neighbors) {
    if (a < b) BORDER_PAIRS.push([a, b]);
  }
}
