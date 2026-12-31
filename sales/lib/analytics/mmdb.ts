import { closeSync, fstatSync, openSync, readSync } from 'node:fs';

// Lecteur minimal du format MaxMind DB (.mmdb), sans dépendance. Le fichier n'est pas chargé en mémoire :
// chaque recherche lit quelques blocs de 4 Ko sur le disque (gardés dans un petit cache), ce qui laisse la
// mémoire du serveur libre même avec une base de 60 Mo. Format : https://maxmind.github.io/MaxMind-DB/

const PAGE = 4096;
const MAX_PAGES = 512; // 2 Mo de cache au plus
const MARKER = Buffer.from([0xab, 0xcd, 0xef, ...Buffer.from('MaxMind.com')]);

export type MmdbValue = string | number | boolean | bigint | Buffer | null | MmdbValue[] | { [k: string]: MmdbValue };

class FileBytes {
  private pages = new Map<number, Buffer>();
  private fd: number;
  readonly size: number;
  constructor(fd: number, size: number) {
    this.fd = fd;
    this.size = size;
  }
  private page(n: number): Buffer {
    let p = this.pages.get(n);
    if (p) {
      // Accès récent : remis en fin de liste (cache LRU).
      this.pages.delete(n);
      this.pages.set(n, p);
      return p;
    }
    p = Buffer.alloc(Math.min(PAGE, this.size - n * PAGE));
    readSync(this.fd, p, 0, p.length, n * PAGE);
    this.pages.set(n, p);
    if (this.pages.size > MAX_PAGES) this.pages.delete(this.pages.keys().next().value as number);
    return p;
  }
  read(off: number, len: number): Buffer {
    if (off < 0 || off + len > this.size) throw new Error('mmdb : lecture hors du fichier');
    const first = Math.floor(off / PAGE);
    const last = Math.floor((off + len - 1) / PAGE);
    if (first === last) return this.page(first).subarray(off - first * PAGE, off - first * PAGE + len);
    const out = Buffer.alloc(len);
    let done = 0;
    for (let n = first; n <= last; n++) {
      const p = this.page(n);
      const start = n === first ? off - first * PAGE : 0;
      const take = Math.min(p.length - start, len - done);
      p.copy(out, done, start, start + take);
      done += take;
    }
    return out;
  }
}

type Bytes = { read(off: number, len: number): Buffer };

const uint = (b: Buffer) => {
  let v = 0;
  for (const x of b) v = v * 256 + x;
  return v;
};

// Décodeur de la section de données. base = début de la section (les pointeurs y sont relatifs).
function decode(bytes: Bytes, base: number, off: number, depth = 0): [MmdbValue, number] {
  if (depth > 32) throw new Error('mmdb : données trop imbriquées');
  const ctrl = bytes.read(off++, 1)[0];
  let type = ctrl >> 5;
  if (type === 1) {
    const ss = (ctrl >> 3) & 3;
    const vvv = ctrl & 7;
    const b = bytes.read(off, ss + 1);
    let p: number;
    if (ss === 0) p = vvv * 256 + b[0];
    else if (ss === 1) p = vvv * 65536 + uint(b) + 2048;
    else if (ss === 2) p = vvv * 16777216 + uint(b) + 526336;
    else p = uint(b);
    const [value] = decode(bytes, base, base + p, depth + 1);
    return [value, off + ss + 1];
  }
  if (type === 0) type = 7 + bytes.read(off++, 1)[0];
  let size = ctrl & 0x1f;
  if (size >= 29) {
    const extra = size - 28;
    const b = bytes.read(off, extra);
    off += extra;
    size = size === 29 ? 29 + b[0] : size === 30 ? 285 + uint(b) : 65821 + uint(b);
  }
  switch (type) {
    case 2:
      return [bytes.read(off, size).toString('utf8'), off + size];
    case 3:
      return [bytes.read(off, 8).readDoubleBE(0), off + 8];
    case 4:
      return [Buffer.from(bytes.read(off, size)), off + size];
    case 5:
    case 6:
      return [size ? uint(bytes.read(off, size)) : 0, off + size];
    case 8: {
      const b = Buffer.alloc(4);
      bytes.read(off, size).copy(b, 4 - size);
      return [b.readInt32BE(0), off + size];
    }
    case 9:
    case 10: {
      let v = 0n;
      for (const x of size ? bytes.read(off, size) : []) v = v * 256n + BigInt(x);
      return [v, off + size];
    }
    case 7: {
      const obj: { [k: string]: MmdbValue } = {};
      for (let i = 0; i < size; i++) {
        const [k, o1] = decode(bytes, base, off, depth + 1);
        const [v, o2] = decode(bytes, base, o1, depth + 1);
        obj[String(k)] = v;
        off = o2;
      }
      return [obj, off];
    }
    case 11: {
      const arr: MmdbValue[] = [];
      for (let i = 0; i < size; i++) {
        const [v, o] = decode(bytes, base, off, depth + 1);
        arr.push(v);
        off = o;
      }
      return [arr, off];
    }
    case 14:
      return [size !== 0, off];
    case 15:
      return [bytes.read(off, 4).readFloatBE(0), off + 4];
    default:
      return [null, off + size];
  }
}

// Adresse texte → octets (4 pour IPv4, 16 pour IPv6). null si l'adresse est invalide.
export function ipBytes(ip: string): number[] | null {
  const s = ip.trim().replace(/^\[|\]$/g, '').replace(/%.*$/, '');
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (v4) {
    const b = v4.slice(1).map(Number);
    return b.every((x) => x <= 255) ? b : null;
  }
  if (!s.includes(':') || !/^[0-9a-fA-F:.]+$/.test(s)) return null;
  // Fin en notation IPv4 (::ffff:1.2.3.4) : réécrite en deux groupes hexadécimaux.
  let head = s;
  const dotted = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(s);
  if (dotted) {
    const t = ipBytes(dotted[1]);
    if (!t) return null;
    head = s.slice(0, -dotted[1].length) + ((t[0] << 8) | t[1]).toString(16) + ':' + ((t[2] << 8) | t[3]).toString(16);
  }
  const parts = head.split('::');
  if (parts.length > 2) return null;
  const grp = (x: string) => (x ? x.split(':') : []);
  const left = grp(parts[0]);
  const right = parts.length === 2 ? grp(parts[1]) : [];
  const fill = parts.length === 2 ? 8 - left.length - right.length : 0;
  if (fill < 0 || (parts.length === 1 && left.length !== 8)) return null;
  const groups = [...left, ...Array(fill).fill('0'), ...right];
  const out: number[] = [];
  for (const g of groups) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null;
    const v = parseInt(g, 16);
    out.push(v >> 8, v & 255);
  }
  if (out.length !== 16) return null;
  // Adresse IPv4 écrite en IPv6 (::ffff:a.b.c.d) : traitée comme IPv4.
  if (out.slice(0, 10).every((x) => x === 0) && out[10] === 255 && out[11] === 255) return out.slice(12);
  return out;
}

export class Mmdb {
  private bytes: FileBytes;
  private fd: number;
  readonly meta: { [k: string]: MmdbValue };
  private nodeCount: number;
  private recordSize: number;
  private treeSize: number;
  private ipVersion: number;
  private v4Start = 0;

  constructor(path: string) {
    this.fd = openSync(path, 'r');
    const size = fstatSync(this.fd).size;
    this.bytes = new FileBytes(this.fd, size);
    const tailLen = Math.min(size, 128 * 1024);
    const tail = this.bytes.read(size - tailLen, tailLen);
    const at = tail.lastIndexOf(MARKER);
    if (at < 0) throw new Error('mmdb : métadonnées introuvables');
    const metaStart = size - tailLen + at + MARKER.length;
    this.meta = decode(this.bytes, metaStart, metaStart)[0] as { [k: string]: MmdbValue };
    this.nodeCount = Number(this.meta.node_count);
    this.recordSize = Number(this.meta.record_size);
    this.ipVersion = Number(this.meta.ip_version);
    if (![24, 28, 32].includes(this.recordSize)) throw new Error('mmdb : taille d’enregistrement inconnue');
    this.treeSize = ((this.recordSize * 2) / 8) * this.nodeCount;
    if (this.ipVersion === 6) {
      let node = 0;
      for (let i = 0; i < 96 && node < this.nodeCount; i++) node = this.record(node, 0);
      this.v4Start = node;
    }
  }

  private record(node: number, bit: number): number {
    const len = this.recordSize / 4;
    const b = this.bytes.read(node * len, len);
    if (this.recordSize === 24) return bit ? uint(b.subarray(3, 6)) : uint(b.subarray(0, 3));
    if (this.recordSize === 28) return bit ? (b[3] & 0x0f) * 16777216 + uint(b.subarray(4, 7)) : (b[3] >> 4) * 16777216 + uint(b.subarray(0, 3));
    return bit ? uint(b.subarray(4, 8)) : uint(b.subarray(0, 4));
  }

  get(ip: string): MmdbValue | null {
    const addr = ipBytes(ip);
    if (!addr) return null;
    if (addr.length === 16 && this.ipVersion === 4) return null;
    let node = addr.length === 4 ? this.v4Start : 0;
    const bits = addr.length * 8;
    for (let i = 0; i < bits && node < this.nodeCount; i++) {
      node = this.record(node, (addr[i >> 3] >> (7 - (i & 7))) & 1);
    }
    if (node <= this.nodeCount) return null;
    const base = this.treeSize + 16;
    const off = node - this.nodeCount - 16 + base;
    return decode(this.bytes, base, off)[0];
  }

  close() {
    closeSync(this.fd);
  }
}
