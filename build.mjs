// Builds the unpacked extension into dist/ (load it at chrome://extensions with
// Developer mode on) and zips it as whisper-dictation.zip.
import { build } from 'esbuild'
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { deflateSync } from 'node:zlib'

rmSync('dist', { recursive: true, force: true })
mkdirSync('dist/ort', { recursive: true })
mkdirSync('dist/icons', { recursive: true })

await build({
  entryPoints: ['src/offscreen.js'],
  bundle: true,
  format: 'esm',
  minify: true,
  outfile: 'dist/offscreen.js',
  // transformers.js has Node-only branches; they are never reached in Chrome.
  external: ['fs', 'path', 'url', 'sharp', 'onnxruntime-node'],
  logLevel: 'warning',
})
for (const f of ['manifest.json', 'background.js', 'setup.html', 'setup.js', 'offscreen.html'])
  cpSync(`src/${f}`, `dist/${f}`)
const ort = 'node_modules/@huggingface/transformers/dist/'
for (const f of ['ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm']) cpSync(ort + f, `dist/ort/${f}`)

// Icon: a white microphone on a red circle, drawn as a PNG without any image library.
function crc32(buf) {
  let c, crc = 0xffffffff
  for (const b of buf) {
    c = (crc ^ b) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}
function png(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1))
  const S = size / 16
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / S, v = (y + 0.5) / S // 16-unit grid
      const inCircle = (u - 8) ** 2 + (v - 8) ** 2 <= 64
      const capsule = Math.abs(u - 8) <= 2.2 && v >= 3 && v <= 9.5 && !(v < 5.2 && (u - 8) ** 2 + (v - 5.2) ** 2 > 4.84) && !(v > 7.3 && (u - 8) ** 2 + (v - 7.3) ** 2 > 4.84)
      const r = Math.hypot(u - 8, v - 7.5)
      const cup = v >= 7.5 && r >= 3.4 && r <= 4.4
      const stem = Math.abs(u - 8) <= 0.55 && v >= 11.8 && v <= 13
      const white = capsule || cup || stem
      const i = y * (size * 4 + 1) + 1 + x * 4
      const [R, G, B, A] = !inCircle ? [0, 0, 0, 0] : white ? [255, 255, 255, 255] : [204, 30, 30, 255]
      raw[i] = R; raw[i + 1] = G; raw[i + 2] = B; raw[i + 3] = A
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    const td = Buffer.concat([Buffer.from(type), data])
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
    return Buffer.concat([len, td, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8; ihdr[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
for (const s of [16, 48, 128]) writeFileSync(`dist/icons/icon${s}.png`, png(s))

rmSync('whisper-dictation.zip', { force: true })
execSync('cd dist && zip -qr ../whisper-dictation.zip .')
console.log('built dist/ and whisper-dictation.zip')
