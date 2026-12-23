import { deflateRawSync } from "node:zlib";

// Generador mínimo de archivos .xlsx (Office Open XML): un ZIP con unos pocos XML.
// Cubre lo que necesitan los reportes: estilos de marca, números y fechas reales, filtros y totales.

export type Estilo = "normal" | "titulo" | "tenue" | "encabezado" | "encabezadoNumero" | "moneda" | "entero" | "fecha" | "total" | "totalMoneda" | "totalEntero";
export type Celda = null | string | { v: string | number | null; e?: Estilo; formula?: string };
export type Hoja = {
  nombre: string;
  anchos: number[];
  filas: Celda[][];
  /** Fila del encabezado (desde 1) de una tabla: queda fija y con filtros hasta `ultima`. */
  tabla?: { fila: number; ultima: number };
};
export type Colores = { marca: string; sobreMarca: string; suave: string };

const ESTILOS: Estilo[] = ["normal", "titulo", "tenue", "encabezado", "encabezadoNumero", "moneda", "entero", "fecha", "total", "totalMoneda", "totalEntero"];

// Los caracteres de control no son válidos en XML y harían que Excel rechace el archivo.
const xml = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** 1 → A, 27 → AA */
export function columna(n: number): string {
  return n > 26 ? columna(Math.floor((n - 1) / 26)) + columna(((n - 1) % 26) + 1) : String.fromCharCode(64 + n);
}

/** Fecha ISO como número de Excel, en hora de Bogotá (UTC−5, sin horario de verano). */
export function fechaExcel(iso: string | null) {
  return iso ? (Date.parse(iso) - 5 * 36e5) / 864e5 + 25569 : null;
}

function hojaXml(h: Hoja, activa: boolean) {
  const filas = h.filas
    .map((f, i) => {
      const celdas = f
        .map((c, j) => {
          if (c === null) return "";
          const { v, e = "normal", formula } = typeof c === "string" ? { v: c } : c;
          const ref = `r="${columna(j + 1)}${i + 1}" s="${ESTILOS.indexOf(e)}"`;
          if (v === null) return `<c ${ref}/>`;
          if (typeof v === "number") return `<c ${ref}>${formula ? `<f>${xml(formula)}</f>` : ""}<v>${v}</v></c>`;
          // Texto en línea: nunca se interpreta como fórmula, aunque empiece por "=".
          return `<c ${ref} t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
        })
        .join("");
      return `<row r="${i + 1}">${celdas}</row>`;
    })
    .join("");
  const t = h.tabla;
  const fija = t ? `<pane ySplit="${t.fila}" topLeftCell="A${t.fila + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/>` : "";
  return (
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>` +
    `<sheetViews><sheetView workbookViewId="0"${activa ? ' tabSelected="1"' : ""} showGridLines="${t ? 1 : 0}">${fija}</sheetView></sheetViews>` +
    `<cols>${h.anchos.map((a, i) => `<col min="${i + 1}" max="${i + 1}" width="${a}" customWidth="1"/>`).join("")}</cols>` +
    `<sheetData>${filas}</sheetData>` +
    (t ? `<autoFilter ref="${rangoFiltro(h)}"/>` : "") +
    `<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>` +
    `<pageSetup orientation="${h.anchos.length > 5 ? "landscape" : "portrait"}" fitToWidth="1" fitToHeight="0"/></worksheet>`
  );
}

const rangoFiltro = (h: Hoja) => `A${h.tabla!.fila}:${columna(h.anchos.length)}${h.tabla!.ultima}`;

function estilosXml(c: Colores) {
  const argb = (hex: string) => `FF${hex.slice(1).toUpperCase()}`;
  const fuente = (extra: string, color = "FF1A2033", t = 11) => `<font>${extra}<sz val="${t}"/><color rgb="${color}"/><name val="Calibri"/><family val="2"/></font>`;
  const relleno = (hex: string) => `<fill><patternFill patternType="solid"><fgColor rgb="${argb(hex)}"/><bgColor indexed="64"/></patternFill></fill>`;
  const xf = (num: number, f: number, r: number, b: number, alinear = "") =>
    `<xf numFmtId="${num}" fontId="${f}" fillId="${r}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${alinear ? ` applyAlignment="1"><alignment ${alinear}/></xf>` : "/>"}`;
  // Mismo orden que ESTILOS.
  const xfs = [
    xf(0, 0, 0, 0),
    xf(0, 1, 0, 0),
    xf(0, 2, 0, 0),
    xf(0, 3, 2, 0, 'vertical="center"'),
    xf(0, 3, 2, 0, 'horizontal="right" vertical="center"'),
    xf(164, 0, 0, 0),
    xf(3, 0, 0, 0),
    xf(165, 0, 0, 0, 'horizontal="left"'),
    xf(0, 4, 3, 1),
    xf(164, 4, 3, 1),
    xf(3, 4, 3, 1),
  ];
  return (
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;$&quot;\\ #,##0"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy\\ hh:mm"/></numFmts>` +
    `<fonts count="5">${fuente("")}${fuente("<b/>", argb(c.marca), 18)}${fuente("", "FF5B6580")}${fuente("<b/>", argb(c.sobreMarca))}${fuente("<b/>")}</fonts>` +
    `<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${relleno(c.marca)}${relleno(c.suave)}</fills>` +
    `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top style="medium"><color rgb="${argb(c.marca)}"/></top><bottom/><diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="${xfs.length}">${xfs.join("")}</cellXfs>` +
    `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
  );
}

const TABLA_CRC = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc32(b: Buffer) {
  let c = 0xffffffff;
  for (const x of b) c = TABLA_CRC[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(archivos: [string, string][]) {
  const partes: Buffer[] = [];
  const indice: Buffer[] = [];
  let posicion = 0;
  for (const [ruta, contenido] of archivos) {
    const nombre = Buffer.from(ruta);
    const datos = Buffer.from(contenido, "utf8");
    const comprimido = deflateRawSync(datos);
    const comun = Buffer.alloc(26); // versión, banderas, método, hora, fecha, CRC, tamaños y largo del nombre
    comun.writeUInt16LE(20, 0);
    comun.writeUInt16LE(8, 4);
    comun.writeUInt16LE(0x21, 8); // 1 de enero de 1980
    comun.writeUInt32LE(crc32(datos), 10);
    comun.writeUInt32LE(comprimido.length, 14);
    comun.writeUInt32LE(datos.length, 18);
    comun.writeUInt16LE(nombre.length, 22);
    const final = Buffer.alloc(14);
    final.writeUInt32LE(posicion, 10);
    indice.push(Buffer.from("PK\x01\x02\x14\x00", "latin1"), comun, final, nombre);
    partes.push(Buffer.from("PK\x03\x04", "latin1"), comun, nombre, comprimido);
    posicion += 30 + nombre.length + comprimido.length;
  }
  const directorio = Buffer.concat(indice);
  const cierre = Buffer.alloc(22);
  cierre.write("PK\x05\x06", 0, "latin1");
  cierre.writeUInt16LE(archivos.length, 8);
  cierre.writeUInt16LE(archivos.length, 10);
  cierre.writeUInt32LE(directorio.length, 12);
  cierre.writeUInt32LE(posicion, 16);
  return Buffer.concat([...partes, directorio, cierre]);
}

export function crearXlsx(hojas: Hoja[], colores: Colores) {
  const cab = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const tipo = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const filtros = hojas
    .map((h, i) => {
      if (!h.tabla) return "";
      const rango = rangoFiltro(h).replace(/([A-Z]+)(\d+)/g, "$$$1$$$2");
      return `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xml(h.nombre)}'!${rango}</definedName>`;
    })
    .join("");
  return zip([
    [
      "[Content_Types].xml",
      `${cab}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${tipo}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${tipo}.styles+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${tipo}.worksheet+xml"/>`).join("")}</Types>`,
    ],
    ["_rels/.rels", `${cab}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    [
      "xl/workbook.xml",
      `${cab}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${rel}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${hojas.map((h, i) => `<sheet name="${xml(h.nombre)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>${filtros ? `<definedNames>${filtros}</definedNames>` : ""}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `${cab}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${hojas.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    ],
    ["xl/styles.xml", cab + estilosXml(colores)],
    ...hojas.map((h, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, cab + hojaXml(h, i === 0)]),
  ]);
}
