import { writeFileSync, mkdirSync } from "node:fs";
import { generarFixtureIngesta, generarPdfSinTexto } from "../src/fixture.js";
import { generarIapeAustral } from "../src/fixture-iape.js";
writeFileSync("data/fixtures/ingesta/metodologia-banco-austral-demo.pdf", await generarFixtureIngesta());
writeFileSync("data/fixtures/ingesta/escaneado-sin-texto.pdf", await generarPdfSinTexto());
mkdirSync("data/fixtures/iape-austral", { recursive: true });
writeFileSync("data/fixtures/iape-austral/iape-banco-austral-demo.pdf", await generarIapeAustral());
writeFileSync("data/fixtures/iape-austral/iape-banco-austral-demo-v2.pdf", await generarIapeAustral(2));
console.log("Fixtures generados en data/fixtures/ (ingesta/ e iape-austral/)");
