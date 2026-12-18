#!/usr/bin/env node
/**
 * Generiše multi-size resources/icon.ico (16/24/32/48/64/128/256)
 * i oštre resources/tray.png (32x32) + resources/tray@16.png (16x16)
 * iz resources/icon.png (fallback: zydive_logo.png u root-u).
 *
 * Zahteva: sharp (preporučeno) ili png-to-ico + sharp.
 * Instaliraj: npm i -D sharp png-to-ico
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const RES = path.join(ROOT, "resources");

const SOURCE_CANDIDATES = [
  path.join(RES, "icon.png"),
  path.join(RES, "zydive_logo.png"),
  path.join(ROOT, "zydive_logo.png"),
  path.join(ROOT, "resources", "zydive_logo.png"),
];

const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

function findSource() {
  for (const p of SOURCE_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function buildIcoFromPngs(entries) {
  const count = entries.length;
  const headerSize = 6 + count * 16;
  let offset = headerSize;
  const header = Buffer.alloc(headerSize);

  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(count, 4);

  const dataChunks = [];
  entries.forEach((e, i) => {
    const base = 6 + i * 16;
    const dim = e.size >= 256 ? 0 : e.size;
    header.writeUInt8(dim, base + 0);
    header.writeUInt8(dim, base + 1);
    header.writeUInt8(0, base + 2);
    header.writeUInt8(0, base + 3);
    header.writeUInt16LE(1, base + 4);
    header.writeUInt16LE(32, base + 6);
    header.writeUInt32LE(e.buf.length, base + 8);
    header.writeUInt32LE(offset, base + 12);
    offset += e.buf.length;
    dataChunks.push(e.buf);
  });

  return Buffer.concat([header, ...dataChunks]);
}

async function trySharp(src) {
  let sharp;
  try {
    sharp = (await import("sharp")).default;
  } catch {
    return false;
  }

  const pngBuffers = [];
  for (const size of ICO_SIZES) {
    const buf = await sharp(src)
      .resize(size, size, {
        fit: "contain",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
        kernel: "lanczos3",
      })
      .png({ compressionLevel: 9, adaptiveFiltering: true })
      .toBuffer();
    pngBuffers.push({ size, buf });
  }

  const tray32 = await sharp(src)
    .resize(32, 32, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
      kernel: "lanczos3",
    })
    .png({ compressionLevel: 9 })
    .toBuffer();
  fs.writeFileSync(path.join(RES, "tray.png"), tray32);

  const tray16 = await sharp(src)
    .resize(16, 16, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
      kernel: "lanczos3",
    })
    .png({ compressionLevel: 9 })
    .toBuffer();
  fs.writeFileSync(path.join(RES, "tray@16.png"), tray16);

  const ico = buildIcoFromPngs(pngBuffers);
  fs.writeFileSync(path.join(RES, "icon.ico"), ico);
  return true;
}

async function tryPngToIco(src) {
  let pngToIco;
  try {
    pngToIco = (await import("png-to-ico")).default;
  } catch {
    return false;
  }
  let sharp;
  try {
    sharp = (await import("sharp")).default;
  } catch {
    return false;
  }

  const tmpDir = path.join(RES, ".tmp-ico");
  fs.mkdirSync(tmpDir, { recursive: true });
  const files = [];
  for (const size of ICO_SIZES) {
    const out = path.join(tmpDir, `icon-${size}.png`);
    await sharp(src)
      .resize(size, size, {
        fit: "contain",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
        kernel: "lanczos3",
      })
      .png({ compressionLevel: 9 })
      .toFile(out);
    files.push(out);
  }
  const icoBuf = await pngToIco(files);
  fs.writeFileSync(path.join(RES, "icon.ico"), icoBuf);

  const tray32 = await sharp(src)
    .resize(32, 32, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
      kernel: "lanczos3",
    })
    .png({ compressionLevel: 9 })
    .toBuffer();
  fs.writeFileSync(path.join(RES, "tray.png"), tray32);

  const tray16 = await sharp(src)
    .resize(16, 16, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
      kernel: "lanczos3",
    })
    .png({ compressionLevel: 9 })
    .toBuffer();
  fs.writeFileSync(path.join(RES, "tray@16.png"), tray16);

  fs.rmSync(tmpDir, { recursive: true, force: true });
  return true;
}

async function main() {
  const src = findSource();
  if (!src) {
    console.error("[icons] Nema izvorne ikonice (resources/icon.png ili zydive_logo.png).");
    process.exit(1);
  }
  console.log(`[icons] Source: ${src}`);

  if (await trySharp(src)) {
    console.log("[icons] Generisano preko sharp (multi-size ICO + tray PNG).");
    return;
  }
  if (await tryPngToIco(src)) {
    console.log("[icons] Generisano preko png-to-ico + sharp.");
    return;
  }
  console.error("[icons] Instaliraj 'sharp' (npm i -D sharp) ili 'png-to-ico' + 'sharp'.");
  process.exit(1);
}

main().catch((err) => {
  console.error("[icons] Greška:", err);
  process.exit(1);
});
