import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dominio } from "@vf/core";
import { REGLAS, REGLAS_COH, textoDocumento } from "@vf/agentes";
import type { PaginaTexto } from "@vf/verificador";

/**
 * Paquete de revisión para hacer la corrida en Claude Code (sin clave de API):
 * documento, requisitos por familia, guías de especialista e instrucciones.
 * La plataforma no confía en lo que vuelva: al importar verifica cada cita por código.
 */

interface Req { id: string; familia: string; seccion: string; cita: string; resumen: string; revisar: string }

export function entradasPaquete(o: {
  corridaId: string;
  dominio: Dominio;
  requisitos: Req[];
  documento: { id: string; nombre: string; sha256: string; paginas: PaginaTexto[] };
  pdf: Buffer;
}): { nombre: string; datos: Buffer | string }[] {
  const familias = [...new Set(o.requisitos.map((r) => r.familia))];
  const guia = (f: string) => {
    const e = o.dominio.especialistas.find((x) => x.id === f);
    return e ? readFileSync(join(o.dominio.dir, e.prompt), "utf8") : `# Familia: ${f}\n\nSin guía específica en el dominio: aplica las reglas generales.\n`;
  };
  const manifiesto = {
    corridaId: o.corridaId, dominio: o.dominio.id, documentoId: o.documento.id, sha256: o.documento.sha256,
    paginas: o.documento.paginas.length, familias: familias.map((f) => ({ id: f, requisitos: o.requisitos.filter((r) => r.familia === f).length })),
  };
  return [
    { nombre: "INSTRUCCIONES.md", datos: instrucciones(o.dominio.nombre, o.documento.nombre, familias, o.requisitos.length) },
    { nombre: "manifiesto.json", datos: JSON.stringify(manifiesto, null, 1) },
    { nombre: "documento.txt", datos: textoDocumento(o.documento.paginas) },
    { nombre: "documento.pdf", datos: o.pdf },
    ...familias.map((f) => ({
      nombre: `requisitos/requisitos-${f}.json`,
      datos: JSON.stringify(o.requisitos.filter((r) => r.familia === f).map((r) => ({ id: r.id, seccion: r.seccion, exigencia: r.cita, resumen: r.resumen, queRevisar: r.revisar })), null, 1),
    })),
    ...familias.map((f) => ({ nombre: `especialistas/${f}.md`, datos: guia(f) })),
  ];
}

function instrucciones(marco: string, doc: string, familias: string[], total: number): string {
  return `# Revisión en Claude Code: ${doc}

Paquete de VALIDA para contrastar este documento contra **${marco}** (${total} requisitos en ${familias.length} familias) sin clave de API.
Abre esta carpeta en Claude Code y pídele: «Sigue INSTRUCCIONES.md».

> El paquete incluye el documento completo. Procésalo solo donde tengas autorización para hacerlo.

## Contenido
- \`documento.txt\`: texto del documento por página (\`<pagina n="…">\`). Es la fuente para copiar citas.
- \`documento.pdf\`: el PDF original.
- \`requisitos/requisitos-<familia>.json\`: requisitos de cada familia. \`exigencia\` es el texto de la norma (fuente de verdad sobre lo que se exige).
- \`especialistas/<familia>.md\`: guía de cada familia.
- \`manifiesto.json\`: identificación del encargo (no lo modifiques).

## Orquestación
1. Lanza un subagente especialista por familia (en paralelo; modelo más capaz). Familias: ${familias.map((f) => `\`${f}\``).join(", ")}.
   Cada uno lee solo \`documento.txt\`, su \`requisitos-<familia>.json\` y su guía, y escribe \`salidas/salida-<familia>.json\`.
2. Lanza un subagente de coherencia que lee solo \`documento.txt\` y escribe \`salidas/salida-coherencia.json\`.
3. Revisa que estén los ${familias.length + 1} archivos y que cada salida de especialista tenga un objeto por requisito asignado.
4. En VALIDA, en el encargo pendiente, pulsa **Importar revisión** y elige todos los \`salida-*.json\`.

## Reglas del especialista
${REGLAS}

Entrega: un arreglo JSON con UN objeto por requisito asignado (todos, sin omitir):
\`\`\`json
[{"requisitoId":"II.3-02","cumple":"No","evidencias":[{"pagina":3,"cita":"texto literal copiado del documento"}],
  "observacion":"qué exige la norma, qué dice el documento y por qué el veredicto",
  "busquedaAusencia":null,"supuestos":[]}]
\`\`\`

## Reglas de coherencia
${REGLAS_COH}

Entrega: un arreglo JSON:
\`\`\`json
[{"id":"C01","tipo":"suma_no_cuadra","descripcion":"qué no cuadra y el cálculo","evidencias":[{"pagina":4,"cita":"texto literal"}]}]
\`\`\`

## Citas
Copia cada cita tal cual desde \`documento.txt\`, dentro de una sola página (puede incluir saltos de línea).
Si tienes el repositorio de VALIDA, verifícalas antes de entregar desde su raíz: \`pnpm -s cita <ruta de esta carpeta>/documento.pdf <pagina> "<cita>"\`.
Al importar, VALIDA verifica todas por código: las que no aparecen en su página quedan marcadas como fallidas y no generan hallazgos.
`;
}
