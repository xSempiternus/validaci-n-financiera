import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import type { Dominio } from "@vf/core";
import { verificarCita, type PaginaTexto, type ResultadoVerificacion } from "@vf/verificador";

const Cita = z.object({ pagina: z.number().int().positive(), cita: z.string().min(1) });

export const ArchivoRequisitos = z.object({
  cobertura: z.array(
    z.object({
      seccion: z.string().min(1),
      paginas: z.tuple([z.number().int().positive(), z.number().int().positive()]),
      estado: z.enum(["cubierta", "no exigible"]),
      razon: z.string().optional(),
      nota: z.string().optional(),
    }).refine((c) => c.estado === "cubierta" || !!c.razon?.trim(), { message: "«no exigible» exige razón" }),
  ),
  supuestos: z.array(z.object({ id: z.string(), etapa: z.string(), queFalta: z.string(), supuestoUsado: z.string(), porQue: z.string(), alternativa: z.string(), efecto: z.string() })),
  observacionesMarco: z.array(Cita.extend({ id: z.string(), observacion: z.string().min(1), contraste: Cita })),
  requisitos: z.array(
    Cita.extend({
      id: z.string().min(1),
      seccion: z.string().min(1),
      familia: z.string().min(1),
      resumen: z.string().min(1),
      revisar: z.string().min(1),
    }),
  ),
});
export type ArchivoRequisitos = z.infer<typeof ArchivoRequisitos>;

export function cargarRequisitos(d: Dominio): ArchivoRequisitos {
  return ArchivoRequisitos.parse(parse(readFileSync(join(d.dir, "requisitos.yaml"), "utf8")));
}

export interface InformeMarco {
  totalRequisitos: number;
  citasVerificadas: number;
  citasFallidas: { id: string; pagina: number; resultado: ResultadoVerificacion }[];
  observacionesFallidas: string[];
  idsDuplicados: string[];
  familiasInvalidas: { id: string; familia: string }[];
  seccionesSinCobertura: string[];
  seccionesCubiertasSinRequisitos: string[];
  requisitosFueraDeRango: { id: string; pagina: number; seccion: string }[];
  paginasSinCobertura: number[];
  porFamilia: Record<string, number>;
  porSeccion: Record<string, number>;
  ok: boolean;
}

/** Audita el archivo de requisitos contra el texto extraído del marco. Solo código: sin LLM. */
export function auditarMarco(d: Dominio, a: ArchivoRequisitos, paginas: PaginaTexto[]): InformeMarco {
  const citasFallidas: InformeMarco["citasFallidas"] = [];
  for (const r of a.requisitos) {
    const v = verificarCita(paginas, r);
    if (!v.verificada) citasFallidas.push({ id: r.id, pagina: r.pagina, resultado: v });
  }
  const observacionesFallidas = a.observacionesMarco.flatMap((o) =>
    [o, o.contraste].filter((c) => !verificarCita(paginas, c).verificada).map((c) => `${o.id} p${c.pagina}`),
  );
  const vistos = new Set<string>();
  const idsDuplicados = a.requisitos.filter((r) => (vistos.has(r.id) ? true : (vistos.add(r.id), false))).map((r) => r.id);
  const familias = new Set(d.especialistas.map((e) => e.id));
  const familiasInvalidas = a.requisitos.filter((r) => !familias.has(r.familia)).map((r) => ({ id: r.id, familia: r.familia }));
  const cob = new Map(a.cobertura.map((c) => [c.seccion, c]));
  const seccionesSinCobertura = [...new Set(a.requisitos.map((r) => r.seccion))].filter((s) => !cob.has(s));
  const conReq = new Set(a.requisitos.map((r) => r.seccion));
  const seccionesCubiertasSinRequisitos = a.cobertura.filter((c) => c.estado === "cubierta" && !conReq.has(c.seccion)).map((c) => c.seccion);
  const requisitosFueraDeRango = a.requisitos
    .filter((r) => {
      const c = cob.get(r.seccion);
      return c && (r.pagina < c.paginas[0] || r.pagina > c.paginas[1]);
    })
    .map((r) => ({ id: r.id, pagina: r.pagina, seccion: r.seccion }));
  const cubiertas = new Set<number>();
  for (const c of a.cobertura) for (let p = c.paginas[0]; p <= c.paginas[1]; p++) cubiertas.add(p);
  const paginasSinCobertura = paginas.map((p) => p.n).filter((n) => !cubiertas.has(n));
  const contar = (k: (r: ArchivoRequisitos["requisitos"][number]) => string) =>
    a.requisitos.reduce<Record<string, number>>((m, r) => ((m[k(r)] = (m[k(r)] ?? 0) + 1), m), {});
  const inf = {
    totalRequisitos: a.requisitos.length,
    citasVerificadas: a.requisitos.length - citasFallidas.length,
    citasFallidas,
    observacionesFallidas,
    idsDuplicados,
    familiasInvalidas,
    seccionesSinCobertura,
    seccionesCubiertasSinRequisitos,
    requisitosFueraDeRango,
    paginasSinCobertura,
    porFamilia: contar((r) => r.familia),
    porSeccion: contar((r) => r.seccion),
  };
  const ok =
    !citasFallidas.length && !observacionesFallidas.length && !idsDuplicados.length && !familiasInvalidas.length &&
    !seccionesSinCobertura.length && !seccionesCubiertasSinRequisitos.length && !requisitosFueraDeRango.length && !paginasSinCobertura.length;
  return { ...inf, ok };
}
