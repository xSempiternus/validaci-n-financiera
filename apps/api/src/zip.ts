import { crc32, deflateRawSync } from "node:zlib";

/** ZIP mínimo (deflate, nombres UTF-8) para el paquete de revisión. Sin dependencias. */
export function zip(entradas: { nombre: string; datos: Buffer | string }[]): Buffer {
  const locales: Buffer[] = [];
  const central: Buffer[] = [];
  let desplazamiento = 0;
  for (const e of entradas) {
    const datos = typeof e.datos === "string" ? Buffer.from(e.datos, "utf8") : e.datos;
    const nombre = Buffer.from(e.nombre, "utf8");
    const comprimido = deflateRawSync(datos);
    const crc = crc32(datos);
    const cab = Buffer.alloc(30);
    cab.writeUInt32LE(0x04034b50, 0);
    cab.writeUInt16LE(20, 4); // versión necesaria
    cab.writeUInt16LE(0x0800, 6); // nombres en UTF-8
    cab.writeUInt16LE(8, 8); // deflate
    cab.writeUInt16LE(0, 10); cab.writeUInt16LE(0x21, 12); // hora/fecha DOS fijas (1980-01-01): el paquete es reproducible
    cab.writeUInt32LE(crc, 14);
    cab.writeUInt32LE(comprimido.length, 18);
    cab.writeUInt32LE(datos.length, 22);
    cab.writeUInt16LE(nombre.length, 26);
    cab.writeUInt16LE(0, 28);
    locales.push(cab, nombre, comprimido);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x0800, 8); cen.writeUInt16LE(8, 10);
    cen.writeUInt16LE(0, 12); cen.writeUInt16LE(0x21, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(comprimido.length, 20);
    cen.writeUInt32LE(datos.length, 24);
    cen.writeUInt16LE(nombre.length, 28);
    cen.writeUInt32LE(desplazamiento, 42);
    central.push(cen, nombre);
    desplazamiento += 30 + nombre.length + comprimido.length;
  }
  const tamCentral = central.reduce((s, b) => s + b.length, 0);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(entradas.length, 8);
  fin.writeUInt16LE(entradas.length, 10);
  fin.writeUInt32LE(tamCentral, 12);
  fin.writeUInt32LE(desplazamiento, 16);
  return Buffer.concat([...locales, ...central, fin]);
}
