import fs from "fs";
import sharp from "sharp";
import path from "path";
import { fileURLToPath } from "url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const input = path.join(root, "public/assets/logo.png");
const output = path.join(root, "public/assets/logo-pdf.png");
const embeddedTs = path.join(root, "src/lib/workshop/logo-pdf-data.ts");

const logo = sharp(input).ensureAlpha();

// Arte clara em fundo escuro → inverte para impressão em papel branco
const inkLogo = await logo
  .resize(480, 110, { fit: "inside", withoutEnlargement: false })
  .negate({ alpha: false })
  .png()
  .toBuffer();

await sharp({
  create: {
    width: 500,
    height: 118,
    channels: 4,
    background: { r: 255, g: 255, b: 255, alpha: 1 },
  },
})
  .composite([{ input: inkLogo, gravity: "centre" }])
  .png()
  .toFile(output);

const baked = fs.readFileSync(output);
const dataUrl = `data:image/png;base64,${baked.toString("base64")}`;
fs.writeFileSync(
  embeddedTs,
  `/** Gerado por scripts/bake-pdf-logo.mjs — não editar à mão */\nexport const LOGO_PDF_DATA_URL = ${JSON.stringify(dataUrl)};\n`,
);

console.log("Wrote", output);
console.log("Wrote", embeddedTs);