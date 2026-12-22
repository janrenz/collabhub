// Baut kleine PowerPoint-Dateien für Tests: ein Folienmaster mit Farben, Schriften, Logo und Hintergrund.
import zlib from 'node:zlib'
import { zipSync, strToU8 } from 'fflate'

/** PNG mit einer Funktion (x, y) → [r, g, b, a] */
export function png (b, h, f) {
  const roh = Buffer.alloc((b * 4 + 1) * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) roh.set(f(x, y), y * (b * 4 + 1) + 1 + x * 4)
  const teil = (typ, d) => { const k = Buffer.concat([Buffer.from(typ), d]); const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const c = Buffer.alloc(4); c.writeUInt32BE(zlib.crc32(k)); return Buffer.concat([l, k, c]) }
  const kopf = Buffer.alloc(13); kopf.writeUInt32BE(b, 0); kopf.writeUInt32BE(h, 4); kopf.set([8, 6, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), teil('IHDR', kopf), teil('IDAT', zlib.deflateSync(roh)), teil('IEND', Buffer.alloc(0))])
}
/** Kreis als Logo in einer Farbe, außen durchsichtig */
export const kreis = (farbe, n = 120) => png(n, n, (x, y) => (Math.hypot(x - n / 2, y - n / 2) < n / 2 - 2 ? [...farbe, 255] : [0, 0, 0, 0]))
export const flaeche = (farbe, b = 64, h = 36) => png(b, h, () => [...farbe, 255])
export const unruhig = (b = 64, h = 36) => png(b, h, (x, y) => ((x >> 2) + (y >> 2)) % 2 ? [10, 10, 10, 255] : [250, 250, 250, 255])

const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const rels = l => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${l.map(([id, art, ziel, modus]) => `<Relationship Id="${id}" Type="${REL}/${art}" Target="${ziel}"${modus ? ` TargetMode="${modus}"` : ''}/>`).join('')}</Relationships>`
const pic = (rid, name, x, y, b, h) => `<p:pic><p:nvPicPr><p:cNvPr id="9" name="${name}"/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/></p:blipFill><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${b}" cy="${h}"/></a:xfrm></p:spPr></p:pic>`
export const FARBEN = { dk1: '1A1A1A', lt1: 'FFFFFF', dk2: '20124D', lt2: 'EEEEEE', accent1: 'C2185B', accent2: '00796B', accent3: 'FBC02D', accent4: '5E35B1', accent5: '0288D1', accent6: '689F38' }

/** bilder: { logo, titel, grund } als PNG; bg: XML im Master */
export function pptx ({ farben = {}, schrift = ['Georgia', 'Calibri'], bilder = {}, bg = '<p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>', karte = 'bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2"', extra = {} } = {}) {
  const f = { ...FARBEN, ...farben }
  const d = {
    '[Content_Types].xml': '<Types/>',
    'ppt/presentation.xml': `<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="1" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId2"/></p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/></p:presentation>`,
    'ppt/_rels/presentation.xml.rels': rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'slide', 'slides/slide1.xml']]),
    'ppt/theme/theme1.xml': `<a:theme ${NS}><a:themeElements><a:clrScheme name="x">${Object.entries(f).map(([k, v]) => `<a:${k}><a:srgbClr val="${v}"/></a:${k}>`).join('')}</a:clrScheme><a:fontScheme name="x"><a:majorFont><a:latin typeface="${schrift[0]}"/></a:majorFont><a:minorFont><a:latin typeface="${schrift[1]}"/></a:minorFont></a:fontScheme></a:themeElements></a:theme>`,
    'ppt/slideMasters/slideMaster1.xml': `<p:sldMaster ${NS}><p:cSld>${bg}<p:spTree>${bilder.grund ? pic('rId9', 'Hintergrund', 0, 0, 12192000, 6858000) : ''}${bilder.logo ? pic('rId8', 'Logo', 10800000, 300000, 900000, 900000) : ''}</p:spTree></p:cSld><p:clrMap ${karte} accent1="accent1" accent2="accent2"/><p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr><a:latin typeface="+mj-lt"/></a:defRPr></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr><a:defRPr><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl1pPr></p:bodyStyle></p:txStyles></p:sldMaster>`,
    'ppt/slideMasters/_rels/slideMaster1.xml.rels': rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml'], ['rId8', 'image', '../media/logo.png'], ['rId9', 'image', '../media/grund.png']]),
    'ppt/slideLayouts/slideLayout1.xml': `<p:sldLayout ${NS} type="title"><p:cSld><p:spTree>${bilder.titel ? pic('rId3', 'Foto', 0, 0, 12192000, 3400000) : ''}</p:spTree></p:cSld></p:sldLayout>`,
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels': rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml'], ['rId3', 'image', '../media/titel.png']]),
    'ppt/slides/slide1.xml': `<p:sld ${NS}><p:cSld><p:spTree/></p:cSld></p:sld>`,
    'ppt/slides/_rels/slide1.xml.rels': rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']]),
    ...extra
  }
  const z = Object.fromEntries(Object.entries(d).filter(([, v]) => v !== null).map(([k, v]) => [k, typeof v === 'string' ? strToU8(v) : new Uint8Array(v)]))
  for (const [k, v] of Object.entries(bilder)) if (v) z[`ppt/media/${k}.png`] = new Uint8Array(v)
  return Buffer.from(zipSync(z))
}
