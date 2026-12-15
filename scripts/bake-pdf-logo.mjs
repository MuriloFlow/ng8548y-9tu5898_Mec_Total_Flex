import fs from "fs";
import sharp from "sharp";
import path from "path";
import { fileURLToPath } from "url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const input = path.join(root, "public/assets/logo-sidebar.png");
const output = path.join(root, "public/assets/logo-pdf.png");
const embeddedTs = path.join(root, "src/lib/workshop/logo-pdf-data.ts");
const sidebarEmbeddedTs = path.join(root, "src/lib/workshop/logo-sidebar-data.ts");

// Logo preta em PNG transparente — compõe em fundo branco para o PDF
const inkLogo = await sharp(input)
  .ensureAlpha()
  .resize(480, 110, { fit: "inside", withoutEnlargement: false })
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

const sidebarBuf = await sharp(input)
  .ensureAlpha()
  .resize(420, 96, { fit: "inside", withoutEnlargement: false })
  .png({ compressionLevel: 9, adaptiveFiltering: true })
  .toBuffer();
const sidebarDataUrl = `data:image/png;base64,${sidebarBuf.toString("base64")}`;
fs.writeFileSync(
  sidebarEmbeddedTs,
  `/** Gerado por scripts/bake-pdf-logo.mjs — não editar à mão */\nexport const LOGO_SIDEBAR_DATA_URL = ${JSON.stringify(sidebarDataUrl)};\n`,
);

console.log("Wrote", output);
console.log("Wrote", embeddedTs);
console.log("Wrote", sidebarEmbeddedTs);