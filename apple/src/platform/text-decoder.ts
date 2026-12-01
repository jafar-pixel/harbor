/**
 * A UTF-8 TextDecoder for engines without one. Harbor's shared code decodes provider responses in
 * chunks ({ stream: true }) and Xtream's base64 names strictly ({ fatal: true }); both are covered.
 * Installed by index.ts only when the engine has no TextDecoder of its own.
 */
export class Utf8Decoder {
  readonly encoding = "utf-8";
  readonly fatal: boolean;
  readonly ignoreBOM = false;
  private pending: number[] = [];
  private bomSeen = false;

  constructor(label = "utf-8", options: { fatal?: boolean } = {}) {
    if (!/^(utf-?8|unicode-1-1-utf-8)$/i.test(label.trim()))
      throw new RangeError(`Unsupported encoding: ${label}`);
    this.fatal = !!options.fatal;
  }

  decode(input?: ArrayBuffer | ArrayBufferView, options: { stream?: boolean } = {}): string {
    const view = !input
      ? new Uint8Array(0)
      : input instanceof ArrayBuffer
        ? new Uint8Array(input)
        : new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    const bytes = this.pending.length ? Uint8Array.from([...this.pending, ...view]) : view;
    this.pending = [];
    let out = "";
    const chunk: number[] = [];
    const flush = () => {
      out += String.fromCharCode(...chunk);
      chunk.length = 0;
    };
    const bad = () => {
      if (this.fatal) throw new TypeError("The encoded data was not valid UTF-8.");
      chunk.push(0xfffd);
    };
    let i = 0;
    while (i < bytes.length) {
      const b = bytes[i]!;
      let need = 0;
      let cp = 0;
      let min = 0;
      if (b < 0x80) {
        cp = b;
      } else if (b >= 0xc2 && b <= 0xdf) {
        need = 1;
        cp = b & 0x1f;
        min = 0x80;
      } else if (b >= 0xe0 && b <= 0xef) {
        need = 2;
        cp = b & 0x0f;
        min = 0x800;
      } else if (b >= 0xf0 && b <= 0xf4) {
        need = 3;
        cp = b & 0x07;
        min = 0x10000;
      } else {
        bad();
        i++;
        continue;
      }
      // A character cut off at the end of this chunk: keep it for the next one.
      if (
        need &&
        options.stream &&
        i + need >= bytes.length &&
        Array.from(bytes.subarray(i + 1)).every((x) => (x & 0xc0) === 0x80)
      ) {
        this.pending = Array.from(bytes.subarray(i));
        break;
      }
      let ok = true;
      let j = 1;
      for (; j <= need; j++) {
        const next = bytes[i + j];
        if (next === undefined || (next & 0xc0) !== 0x80) {
          ok = false;
          break;
        }
        cp = (cp << 6) | (next & 0x3f);
      }
      if (!ok || cp < min || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
        bad();
        i += Math.max(1, j);
        continue;
      }
      i += need + 1;
      if (!this.bomSeen && out.length === 0 && chunk.length === 0 && cp === 0xfeff) {
        this.bomSeen = true;
        continue;
      }
      this.bomSeen = true;
      if (cp > 0xffff) {
        cp -= 0x10000;
        chunk.push(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
      } else chunk.push(cp);
      if (chunk.length >= 8192) flush();
    }
    flush();
    if (!options.stream) {
      if (this.pending.length) {
        this.pending = [];
        bad();
        flush();
      }
      this.bomSeen = false;
    }
    return out;
  }
}
