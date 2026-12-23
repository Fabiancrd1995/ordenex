// Valor en letras para los comprobantes: 242500 → "Doscientos cuarenta y dos mil quinientos pesos".

const HASTA_29 =
  "cero un dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiún veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve".split(" ");
const DECENAS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const CENTENAS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];

function hasta999(n: number): string {
  if (n === 100) return "cien";
  if (n >= 100) return [CENTENAS[Math.floor(n / 100)], n % 100 ? hasta999(n % 100) : ""].filter(Boolean).join(" ");
  if (n < 30) return HASTA_29[n];
  return DECENAS[Math.floor(n / 10)] + (n % 10 ? ` y ${HASTA_29[n % 10]}` : "");
}

function hastaMillon(n: number): string {
  const miles = Math.floor(n / 1000);
  const resto = n % 1000;
  return [miles === 1 ? "mil" : miles ? `${hasta999(miles)} mil` : "", resto || !miles ? hasta999(resto) : ""].filter(Boolean).join(" ");
}

export function pesosEnLetras(valor: number | string) {
  const n = Math.round(Number(valor));
  if (!Number.isFinite(n) || n < 0 || n >= 1e12) return "";
  const millones = Math.floor(n / 1e6);
  const resto = n % 1e6;
  const texto = [
    millones === 1 ? "un millón" : millones ? `${hastaMillon(millones)} millones` : "",
    resto || !millones ? hastaMillon(resto) : "",
  ]
    .filter(Boolean)
    .join(" ");
  const moneda = n === 1 ? "peso" : millones && !resto ? "de pesos" : "pesos";
  return `${texto.charAt(0).toUpperCase()}${texto.slice(1)} ${moneda}`;
}
