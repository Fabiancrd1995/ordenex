// Apariencia de la empresa: tema de fondo + color de marca.
// Funciones puras: las usa el servidor (layout) y el navegador (vista previa).

type Base = {
  nombre: string;
  descripcion: string;
  claro: boolean;
  marca: string; // color de marca sugerido si la empresa no elige uno
  fondo: string;
  superficies: [string, string, string];
  bordes: [string, string];
  textos: [string, string, string];
};

export const TEMAS = {
  "azul-noche": {
    nombre: "Azul noche",
    descripcion: "El original",
    claro: false,
    marca: "#4f5bd5",
    fondo: "#090d18",
    superficies: ["#10162a", "#161e36", "#1d2744"],
    bordes: ["#243052", "#33416b"],
    textos: ["#e3e7f2", "#a0a9c4", "#6c7695"],
  },
  grafito: {
    nombre: "Grafito",
    descripcion: "Gris neutro",
    claro: false,
    marca: "#2563eb",
    fondo: "#0f1012",
    superficies: ["#17181b", "#1f2124", "#292b2f"],
    bordes: ["#34373c", "#4a4e55"],
    textos: ["#ececee", "#b8bbc1", "#989ca4"],
  },
  bosque: {
    nombre: "Bosque",
    descripcion: "Verde oscuro",
    claro: false,
    marca: "#1b7a50",
    fondo: "#07130e",
    superficies: ["#0d1d16", "#13291f", "#1b3629"],
    bordes: ["#24473a", "#356351"],
    textos: ["#e2f0e8", "#adc6ba", "#8cab9c"],
  },
  vino: {
    nombre: "Vino",
    descripcion: "Rojo sobrio",
    claro: false,
    marca: "#b8325a",
    fondo: "#170a0e",
    superficies: ["#221016", "#2e1720", "#3c1f2b"],
    bordes: ["#50293a", "#713c53"],
    textos: ["#f5e6ea", "#d3b5be", "#b8959f"],
  },
  amarillo: {
    nombre: "Amarillo",
    descripcion: "Fuerte y llamativo",
    claro: true,
    marca: "#1e3a8a",
    fondo: "#ffd21f",
    superficies: ["#fffdf2", "#fff6cf", "#ffeb99"],
    bordes: ["#ecd06a", "#c9a52a"],
    textos: ["#231c05", "#4a3d0f", "#5b4c15"],
  },
  claro: {
    nombre: "Claro",
    descripcion: "Fondo blanco",
    claro: true,
    marca: "#4f5bd5",
    fondo: "#f3f5fa",
    superficies: ["#ffffff", "#f6f8fc", "#e8ecf4"],
    bordes: ["#d9dfea", "#b8c1d3"],
    textos: ["#1a2033", "#4a5470", "#5b6580"],
  },
} satisfies Record<string, Base>;

export type CodigoTema = keyof typeof TEMAS;
export const TEMA_INICIAL: CodigoTema = "azul-noche";
export const esTema = (v: unknown): v is CodigoTema => typeof v === "string" && Object.hasOwn(TEMAS, v);
export const esColor = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

export const COLORES_SUGERIDOS = [
  { nombre: "Azul", valor: "#2563eb" },
  { nombre: "Índigo", valor: "#4f5bd5" },
  { nombre: "Violeta", valor: "#7c3aed" },
  { nombre: "Turquesa", valor: "#0d9488" },
  { nombre: "Verde", valor: "#16a34a" },
  { nombre: "Amarillo", valor: "#facc15" },
  { nombre: "Naranja", valor: "#ea580c" },
  { nombre: "Rojo", valor: "#dc2626" },
];

const canales = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Mezcla `b` sobre `a` en la proporción indicada (0 a 1). */
export function mezclar(a: string, b: string, parte: number) {
  const [ca, cb] = [canales(a), canales(b)];
  return "#" + ca.map((v, i) => Math.round(v + (cb[i] - v) * parte).toString(16).padStart(2, "0")).join("");
}

function luminancia(hex: string) {
  const [r, g, b] = canales(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste WCAG entre dos colores (1 a 21). */
export function contraste(a: string, b: string) {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Aclara u oscurece el color hasta que se lea (4.5:1) sobre los fondos y sobre su propio tinte al 15 %. */
function legible(color: string, fondos: string[], claro: boolean) {
  for (let i = 0; i <= 50; i++) {
    const c = mezclar(color, claro ? "#000000" : "#ffffff", i / 50);
    if (fondos.every((f) => contraste(c, f) >= 4.5 && contraste(c, mezclar(f, c, 0.15)) >= 4.5)) return c;
  }
  return claro ? "#000000" : "#ffffff";
}

/** Variables CSS de la apariencia elegida. Los valores desconocidos vuelven a los originales. */
export function variablesTema(tema?: string | null, colorMarca?: string | null): Record<string, string> {
  const codigo = esTema(tema) ? tema : TEMA_INICIAL;
  const t: Base = TEMAS[codigo];
  const marca = (esColor(colorMarca) ? colorMarca : t.marca).toLowerCase();
  const original = codigo === TEMA_INICIAL && marca === t.marca;
  const [s1, s2, s3] = t.superficies;

  const base = {
    "color-scheme": t.claro ? "light" : "dark",
    "--color-fondo": t.fondo,
    "--color-superficie": s1,
    "--color-superficie-2": s2,
    "--color-superficie-3": s3,
    "--color-borde": t.bordes[0],
    "--color-borde-fuerte": t.bordes[1],
    "--color-texto": t.textos[0],
    "--color-texto-suave": t.textos[1],
    "--color-texto-tenue": t.textos[2],
    "--base-clara": t.claro ? s1 : "transparent",
    "--color-sombra": t.claro ? "rgb(0 0 0 / 0.14)" : "rgb(0 0 0 / 0.4)",
  };

  // Los avisos conservan su significado (verde, amarillo, rojo); solo se ajusta el tono para que se lean.
  const estado = (c: string) => (codigo === TEMA_INICIAL ? c : legible(c, [t.fondo, s1, s2], t.claro));
  const avisos = {
    "--color-exito": estado("#2ea676"),
    "--color-alerta": estado("#d6a23d"),
    "--color-peligro": estado("#e05561"),
    "--color-info": estado("#4d9de0"),
    "--color-violeta": "#6b46c1",
    "--color-violeta-claro": estado("#8b6ae0"),
  };

  if (original) {
    return {
      ...base,
      ...avisos,
      "--color-primario": "#4f5bd5",
      "--color-primario-claro": "#6c78ea",
      "--color-primario-oscuro": "#3a44ad",
      "--color-sobre-marca": "#ffffff",
      "--marca-1": "#2f5fd0",
      "--marca-2": "#4f5bd5",
      "--marca-3": "#6b46c1",
      "--texto-marca-1": "#7c9bf0",
      "--texto-marca-2": "#a487e8",
    };
  }

  // El degradado se aleja del color de la letra, así el texto del botón siempre se lee.
  const blanco = contraste("#ffffff", marca) >= 4.5;
  const extremo = blanco ? "#000000" : "#ffffff";
  const enlace = legible(marca, [t.fondo, s1, s2, s3], t.claro);
  return {
    ...base,
    ...avisos,
    "--color-primario": marca,
    "--color-primario-claro": enlace,
    "--color-primario-oscuro": mezclar(marca, "#000000", 0.25),
    "--color-sobre-marca": blanco ? "#ffffff" : "#000000",
    "--marca-1": marca,
    "--marca-2": mezclar(marca, extremo, 0.1),
    "--marca-3": mezclar(marca, extremo, 0.25),
    "--texto-marca-1": enlace,
    "--texto-marca-2": enlace,
  };
}
