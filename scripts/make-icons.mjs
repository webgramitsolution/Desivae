// Rebuilds every brand image from the logo files, so a new logo is one command:
//   1. replace public/cdn/desivae-logo-transparent.png (wide wordmark, transparent)
//      and, optionally, public/cdn/desivae-mark.png (small square-ish mark for favicons)
//   2. npm run icons   (then bump the ?v= numbers in index.html + manifest so browsers refetch)
// Writes: favicon.png/.ico, apple-touch-icon*.png, icon-192/512 (+ maskable), splash-*.png, og-image.jpg
import fs from "node:fs";
import sharp from "sharp";

const LOGO = "public/cdn/desivae-logo-transparent.png";
const MARK = fs.existsSync("public/cdn/desivae-mark.png") ? "public/cdn/desivae-mark.png" : LOGO;
const BG = "#ffffff";
const BRAND = "#5a4fcf";
const TAGLINE = "Temple Prasad & Devotional Offerings";

// logo scaled to `share` of the canvas width (and never taller than `share` of its height), centred on BG
async function canvas(src, width, height, share) {
  const logo = await sharp(src)
    .trim()
    .resize({ width: Math.round(width * share), height: Math.round(height * share), fit: "inside" })
    .toBuffer();
  return sharp({ create: { width, height, channels: 4, background: BG } }).composite([{ input: logo, gravity: "center" }]);
}

const png = async (src, size, file, share) => (await canvas(src, size, size, share)).png().toFile(`public/${file}`);

// Small favicons use the mark; app icons use the full wordmark (readable from 152px up)
await png(MARK, 64, "favicon.png", 0.92);
for (const size of [152, 167, 180]) await png(LOGO, size, `apple-touch-icon-${size}.png`, 0.8);
await png(LOGO, 180, "apple-touch-icon.png", 0.8);
for (const size of [192, 512]) {
  await png(LOGO, size, `icon-${size}.png`, 0.8);
  await png(LOGO, size, `icon-maskable-${size}.png`, 0.62); // stays inside the maskable safe circle
}

// favicon.ico with 16/32/48 PNG frames (ICO files may embed PNG data directly)
const frames = await Promise.all([16, 32, 48].map(async (s) => [s, await (await canvas(MARK, s, s, 0.92)).png().toBuffer()]));
const header = Buffer.alloc(6 + 16 * frames.length);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(frames.length, 4);
let offset = header.length;
frames.forEach(([s, data], i) => {
  const e = 6 + 16 * i;
  header.writeUInt8(s, e);
  header.writeUInt8(s, e + 1);
  header.writeUInt16LE(1, e + 4); // colour planes
  header.writeUInt16LE(32, e + 6); // bits per pixel
  header.writeUInt32LE(data.length, e + 8);
  header.writeUInt32LE(offset, e + 12);
  offset += data.length;
});
fs.writeFileSync("public/favicon.ico", Buffer.concat([header, ...frames.map(([, d]) => d)]));

// iOS launch screens: logo centred on white
for (const f of fs.readdirSync("public").filter((n) => /^splash-\d+x\d+\.png$/.test(n))) {
  const [w, h] = f.match(/(\d+)x(\d+)/).slice(1).map(Number);
  await (await canvas(LOGO, w, h, 0.5)).png().toFile(`public/${f}`);
}

// Link preview (WhatsApp, Facebook, X): logo + tagline + brand bar
const og = await sharp(LOGO).trim().resize({ width: 640, height: 200, fit: "inside" }).toBuffer();
const text = Buffer.from(
  `<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
    <text x="600" y="455" font-family="Arial, Helvetica, sans-serif" font-size="40" fill="#444" text-anchor="middle">${TAGLINE.replace("&", "&amp;")}</text>
    <rect x="0" y="600" width="1200" height="30" fill="${BRAND}"/>
  </svg>`,
);
await sharp({ create: { width: 1200, height: 630, channels: 3, background: BG } })
  .composite([{ input: og, top: 170, left: Math.round((1200 - (await sharp(og).metadata()).width) / 2) }, { input: text, top: 0, left: 0 }])
  .jpeg({ quality: 88 })
  .toFile("public/og-image.jpg");

console.log("icons, splash screens and og-image rebuilt from", LOGO, "and", MARK);
