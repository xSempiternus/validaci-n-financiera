import { writeFileSync } from "node:fs";
import { generarFixtureIngesta, generarPdfSinTexto } from "../src/fixture.js";
writeFileSync("data/fixtures/ingesta/metodologia-banco-austral-demo.pdf", await generarFixtureIngesta());
writeFileSync("data/fixtures/ingesta/escaneado-sin-texto.pdf", await generarPdfSinTexto());
console.log("Fixtures de ingesta generados en data/fixtures/ingesta/");
