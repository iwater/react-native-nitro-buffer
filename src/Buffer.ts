import { NitroModules } from 'react-native-nitro-modules'
import type { NitroBuffer } from './NitroBuffer.nitro'

// Lazily load the native module
let _native: NitroBuffer | undefined

function getNative(): NitroBuffer {
    if (!_native) {
        _native = NitroModules.createHybridObject<NitroBuffer>('NitroBuffer')
    }
    return _native
}

// ── Unknown encoding rejection (issue #3) ──────────────────────────────────
// Node's `ERR_UNKNOWN_ENCODING` is a `TypeError` with an own `code` property.
// The message preserves the caller's verbatim argument (e.g. `NOPE` is not lowercased).
// Consumers branch on `err.code === 'ERR_UNKNOWN_ENCODING'` (including `assert.throws(fn, { code })`),
// so throwing a plain TypeError is not sufficient.
//
// ⚠️ Validation rules differ across entry points and cannot be unified into a single switch:
//   · `Buffer.from(str, enc)`: Validates against the table only when enc is a non-empty string
//     (Node's `fromString` explicitly checks `encoding.length !== 0`); non-strings are ignored -> utf8.
//   · `toString` / `indexOf` / `lastIndexOf`: Follows `getEncoding` semantics — empty string is also treated as unknown.
//   · `write`: Empty string and `null` default to utf8; other unknown values throw.
//   · `byteLength` / `isEncoding`: Never throw (Node treats unknown encodings as utf8 for length calculation).
function throwUnknownEncoding(enc: any): never {
    const error: any = new TypeError(`Unknown encoding: ${enc}`)
    error.code = 'ERR_UNKNOWN_ENCODING'
    throw error
}

function errInvalidArgType(name: string, expected: string, actual: any): never {
    const typeStr = actual === null
        ? 'null'
        : actual === undefined
            ? 'undefined'
            : typeof actual === 'string'
                ? `type string ('${actual}')`
                : typeof actual === 'object'
                    ? (actual.constructor && actual.constructor.name ? `an instance of ${actual.constructor.name}` : 'an instance of Object')
                    : `type ${typeof actual} (${String(actual)})`
    const msg = name === 'first'
        ? `The first argument must be ${expected}. Received ${typeStr}`
        : `The "${name}" argument must be ${expected}. Received ${typeStr}`
    const error: any = new TypeError(msg)
    error.code = 'ERR_INVALID_ARG_TYPE'
    throw error
}

function errOutOfRange(name: string, range: string, value: any): never {
    const error: any = new RangeError(`The value of "${name}" is out of range. It must be ${range}. Received ${value}`)
    error.code = 'ERR_OUT_OF_RANGE'
    throw error
}

function errBufferOutOfBounds(): never {
    const error: any = new RangeError('Attempt to access memory outside buffer bounds')
    error.code = 'ERR_BUFFER_OUT_OF_BOUNDS'
    throw error
}

function errInvalidArgValue(name: string, value: any): never {
    const valStr = typeof value === 'string' ? `'${value}'` : String(value)
    const error: any = new TypeError(`The argument '${name}' is invalid. Received ${valStr}`)
    error.code = 'ERR_INVALID_ARG_VALUE'
    throw error
}

function validateNumber(value: any, name: string): void {
    if (typeof value !== 'number') {
        errInvalidArgType(name, 'of type number', value)
    }
}

function validateSize(size: any): number {
    validateNumber(size, 'size')
    if (size < 0 || size > 9007199254740991 || Number.isNaN(size)) {
        errOutOfRange('size', '>= 0 && <= 9007199254740991', size)
    }
    return Math.trunc(size)
}

function validateOffset(value: any, ext: number, length: number): number {
    validateNumber(value, 'offset')
    if (!Number.isInteger(value)) {
        errOutOfRange('offset', 'an integer', value)
    }
    const max = length - ext
    if (max < 0) {
        if (value < 0) errOutOfRange('offset', `>= 0 and <= ${max}`, value)
        errBufferOutOfBounds()
    }
    if (value < 0 || value > max) {
        errOutOfRange('offset', `>= 0 and <= ${max}`, value)
    }
    return value
}

function validateInt(value: any, name: string, min: number, max: number): number {
    const num = +value
    if (num < min || num > max) {
        errOutOfRange(name, `>= ${min} and <= ${max}`, value)
    }
    return Number.isNaN(num) ? 0 : num
}

function formatBigIntUnderscore(value: bigint): string {
    const neg = value < 0n
    const digits = (neg ? -value : value).toString()
    const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '_')
    return (neg ? '-' : '') + grouped + 'n'
}

function validateBigInt(value: any, name: string, min: bigint, max: bigint): void {
    if (typeof value !== 'bigint') {
        throw new TypeError('Cannot mix BigInt and other types, use explicit conversions')
    }
    if (value < min || value > max) {
        const range = min < 0n
            ? '>= -(2n ** 63n) and < 2n ** 63n'
            : '>= 0n and < 2n ** 64n'
        errOutOfRange(name, range, formatBigIntUnderscore(value))
    }
}

function validateByteLength(byteLength: any): number {
    validateNumber(byteLength, 'byteLength')
    if (!Number.isInteger(byteLength)) {
        errOutOfRange('byteLength', 'an integer', byteLength)
    }
    if (byteLength < 1 || byteLength > 6) {
        errOutOfRange('byteLength', '>= 1 and <= 6', byteLength)
    }
    return byteLength
}

export class BufferImpl extends Uint8Array {
    static poolSize = 8192

    constructor(length: number)
    constructor(array: Uint8Array)
    constructor(arrayBuffer: ArrayBuffer, byteOffset?: number, length?: number)
    constructor(string: string, encoding?: string)
    constructor(arg: any, encodingOrOffset?: any, length?: any) {
        // Handling different constructor arguments roughly
        if (typeof arg === 'number') {
            if (arg < 0 || arg > 9007199254740991 || Number.isNaN(arg)) {
                errOutOfRange('size', '>= 0 && <= 9007199254740991', arg)
            }
            super(Math.trunc(arg))
        } else if (typeof arg === 'string') {
            // issue #3: Node's `fromString` validates the table only when encoding is a non-empty string;
            // non-strings (`Buffer.from('abc', 5)`) and empty strings are ignored -> default to utf8.
            // Previously `encodingOrOffset || 'utf8'` passed 5 to `_normalizeEncoding`
            // -> `5.toLowerCase is not a function` (Node accepts it and defaults to utf8).
            let encoding: string
            if (typeof encodingOrOffset === 'string' && encodingOrOffset.length !== 0) {
                if (!Buffer.isEncoding(encodingOrOffset)) throwUnknownEncoding(encodingOrOffset)
                encoding = Buffer._normalizeEncoding(encodingOrOffset)
            } else {
                encoding = 'utf8'
            }
            // ⚠️ Use `Buffer.byteLength` instead of native `byteLength`: the predicted size for `hex` /
            // `base64` / `base64url` is calculated from the JS string length (UTF-16 code units),
            // which is only known on the JS side (see comments in `byteLength`).
            const len = Buffer.byteLength(arg, encoding)
            super(len)
            const written = getNative().write(this.buffer as ArrayBuffer, arg, 0, len, encoding)
            // ⚠️ Node's `Buffer.from(str, enc).length` is the actual number of decoded bytes, whereas
            // `byteLength()` is only an estimated prediction — they can diverge for `hex` / `base64`.
            // In Node v22.12.0:
            //   `Buffer.byteLength('Y W J j','base64')` = 5, but
            //   `Buffer.from('Y W J j','base64').length`  = 3
            //   `Buffer.byteLength('61zz','hex')`       = 2, but
            //   `Buffer.from('61zz','hex').length`      = 1
            // A Uint8Array cannot change length after `super(len)`, so we allocate and return an exact-sized
            // Buffer matching actual written bytes (returning an object from a constructor is valid in JS).
            if (written < len) {
                const exact = Buffer.allocUnsafe(written)
                exact.set(this.subarray(0, written))
                return exact
            }
        } else if (arg instanceof Uint8Array) {
            super(arg)
        } else if (arg instanceof ArrayBuffer) {
            super(arg, encodingOrOffset, length)
        } else if (Object.prototype.toString.call(arg) === '[object ArrayBuffer]') {
            super(arg, encodingOrOffset, length)
        } else if (typeof arg === 'object' && arg !== null && arg.type === 'Buffer' && Array.isArray(arg.data)) {
            // Buffer.from({ type: 'Buffer', data: [...] })
            super(arg.data)
        } else if (typeof arg === 'object' && arg !== null) {
            super(arg)
        } else {
            errInvalidArgType('first', 'of type string or an instance of Buffer, ArrayBuffer, or Array or an Array-like Object', arg)
        }
    }

    get parent(): ArrayBuffer {
        return this.buffer as ArrayBuffer
    }

    static of(...items: number[]): Buffer {
        const u8 = Uint8Array.of(...items)
        return Buffer.from(u8)
    }

    static from(value: any, encodingOrOffset?: any, length?: any): Buffer {
        if (typeof value === 'string') {
            return new Buffer(value, encodingOrOffset)
        }
        if (value instanceof Uint8Array) {
            const buf = Buffer.allocUnsafe(value.length)
            buf.set(value)
            return buf
        }
        if (value instanceof ArrayBuffer || Object.prototype.toString.call(value) === '[object ArrayBuffer]') {
            const byteLength = value.byteLength
            const offset = encodingOrOffset === undefined ? 0 : Number(encodingOrOffset)
            if (offset < 0) {
                throw new RangeError(`Start offset ${offset} is outside the bounds of the buffer`)
            }
            if (offset > byteLength) {
                const err: any = new RangeError('"offset" is outside of buffer bounds')
                err.code = 'ERR_BUFFER_OUT_OF_BOUNDS'
                throw err
            }
            const len = length === undefined ? byteLength - offset : Number(length)
            if (len < 0 || offset + len > byteLength) {
                const err: any = new RangeError('"length" is outside of buffer bounds')
                err.code = 'ERR_BUFFER_OUT_OF_BOUNDS'
                throw err
            }
            return new Buffer(value, offset, len)
        }
        if (ArrayBuffer.isView(value)) {
            const u8 = new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
            const buf = Buffer.allocUnsafe(u8.length)
            buf.set(u8)
            return buf
        }
        if (Array.isArray(value)) {
            return new Buffer(new Uint8Array(value).buffer)
        }
        if (typeof value === 'object' && value !== null) {
            if (value.type === 'Buffer' && Array.isArray(value.data)) {
                return new Buffer(new Uint8Array(value.data).buffer)
            }
            if (typeof value.length === 'number') {
                return new Buffer(new Uint8Array(value).buffer)
            }
            if (typeof value.valueOf === 'function') {
                const val = value.valueOf()
                if (val !== null && val !== value) {
                    return Buffer.from(val, encodingOrOffset, length)
                }
            }
        }
        errInvalidArgType('first', 'of type string or an instance of Buffer, ArrayBuffer, or Array or an Array-like Object', value)
    }

    static alloc(size: number, fill?: string | Buffer | number, encoding?: string): Buffer {
        const len = validateSize(size)
        // Fast path: use Uint8Array directly to avoid Buffer constructor overhead
        const buf = new Uint8Array(len) as unknown as Buffer
        Object.setPrototypeOf(buf, Buffer.prototype)

        if (fill !== undefined && len > 0) {
            if (typeof fill === 'string' && encoding !== undefined && typeof encoding === 'string') {
                buf.fill(fill, 0, len, encoding)
            } else {
                buf.fill(fill, 0, len)
            }
        }
        return buf
    }

    static allocUnsafe(size: number): Buffer {
        const len = validateSize(size)
        const buf = new Uint8Array(len) as unknown as Buffer
        Object.setPrototypeOf(buf, Buffer.prototype)
        return buf
    }

    static allocUnsafeSlow(size: number): Buffer {
        return Buffer.allocUnsafe(size)
    }

    static byteLength(string: string | ArrayBuffer | ArrayBufferView, encoding: string = 'utf8'): number {
        // Node's `byteLength` accepts 4 types of arguments: string / Buffer / TypedArray / ArrayBuffer.
        // Previously only string was accepted, causing the native layer to throw `Value is an object, expected a String`.
        // This broke packages like got@11 which calls `Buffer.byteLength(chunk)` inside an async iterator loop.
        if (typeof string !== 'string') {
            if (string instanceof ArrayBuffer) return string.byteLength
            if (typeof SharedArrayBuffer !== 'undefined' && string instanceof SharedArrayBuffer) {
                return (string as any).byteLength
            }
            if (ArrayBuffer.isView(string)) return (string as ArrayBufferView).byteLength
            errInvalidArgType('string', 'of type string or an instance of Buffer or ArrayBuffer', string)
        }
        // Node's `byteLength` never throws on any encoding: non-strings (null / 5 / true / {})
        // and unknown strings are all counted as utf8 (in Node v22.11.0, all return `string.length`).
        // Previously, passing a non-string directly to `_normalizeEncoding` caused `null.toLowerCase` to crash.
        const enc = Buffer._normalizeEncoding(typeof encoding === 'string' ? encoding : 'utf8')
        // ⚠️ In Node, `byteLength` for `hex` / `base64` / `base64url` is an estimate calculated from
        // JS string length (UTF-16 code units), NOT from the actual decoded byte count.
        // Tested against Node v22.12.0:
        //   `hex`                = `len >>> 1`
        //   `base64`/`base64url` = `floor((len - min(trailing '=' count, 2)) * 3 / 4)`
        // E.g.: `byteLength('中文','hex')`      = 1 (not 3)
        //       `byteLength('Y W J j','base64')` = 5 (whereas `Buffer.from('Y W J j','base64').length` is 3)
        // The native side only receives UTF-8 bytes and cannot see JS string length, so this must be computed in JS.
        // (The actual length for `Buffer.from` is truncated based on actual bytes written; see constructor).
        if (enc === 'hex') return string.length >>> 1
        if (enc === 'base64' || enc === 'base64url') {
            let pad = 0
            for (let i = string.length - 1; i >= 0 && pad < 2 && string.charCodeAt(i) === 0x3d; i--) pad++
            return Math.floor((string.length - pad) * 3 / 4)
        }
        return getNative().byteLength(string, enc)
    }

    static isBuffer(obj: any): obj is Buffer {
        return obj instanceof Buffer
    }

    static compare(buf1: Uint8Array, buf2: Uint8Array): number {
        if (!(buf1 instanceof Uint8Array)) {
            errInvalidArgType('buf1', 'an instance of Buffer or Uint8Array', buf1)
        }
        if (!(buf2 instanceof Uint8Array)) {
            errInvalidArgType('buf2', 'an instance of Buffer or Uint8Array', buf2)
        }
        if (buf1 === buf2) return 0
        return getNative().compare(buf1.buffer as ArrayBuffer, buf1.byteOffset, buf1.byteLength, buf2.buffer as ArrayBuffer, buf2.byteOffset, buf2.byteLength)
    }

    equals(otherBuffer: Uint8Array): boolean {
        if (!(otherBuffer instanceof Uint8Array)) {
            errInvalidArgType('otherBuffer', 'an instance of Buffer or Uint8Array', otherBuffer)
        }
        if (this === otherBuffer) return true
        return Buffer.compare(this, otherBuffer) === 0
    }

    static copyBytesFrom(view: ArrayBufferView, offset?: number, length?: number): Buffer {
        if (!ArrayBuffer.isView(view) || view instanceof DataView) {
            errInvalidArgType('view', 'an instance of TypedArray', view)
        }
        const bpe = (view as any).BYTES_PER_ELEMENT || 1
        const viewLen = (view as any).length as number
        const start = offset === undefined ? 0 : Number(offset)
        if (start < 0 || !Number.isInteger(start)) {
            errOutOfRange('offset', '>= 0 && <= 9007199254740991', offset)
        }
        if (start >= viewLen) return Buffer.alloc(0)
        const avail = viewLen - start
        let len = length === undefined ? avail : Number(length)
        if (len < 0 || !Number.isInteger(len)) {
            errOutOfRange('length', '>= 0 && <= 9007199254740991', length)
        }
        if (len > avail) len = avail
        const byteLen = len * bpe
        const buf = Buffer.allocUnsafe(byteLen)
        const src = new Uint8Array(view.buffer, view.byteOffset + start * bpe, byteLen)
        buf.set(src)
        return buf
    }

    static concat(list: Uint8Array[], totalLength?: number): Buffer {
        if (!Array.isArray(list)) {
            errInvalidArgType('list', 'an instance of Array', list)
        }
        if (list.length === 0) {
            return Buffer.alloc(0)
        }
        let len = 0
        for (let i = 0; i < list.length; i++) {
            const item = list[i]
            if (!(item instanceof Uint8Array)) {
                errInvalidArgType(`list[${i}]`, 'an instance of Buffer or Uint8Array', item)
            }
            len += item.length
        }
        if (totalLength !== undefined) {
            validateNumber(totalLength, 'length')
            if (!Number.isInteger(totalLength)) {
                errOutOfRange('length', 'an integer', totalLength)
            }
            if (totalLength < 0 || totalLength > 9007199254740991) {
                errOutOfRange('length', '>= 0 && <= 9007199254740991', totalLength)
            }
            len = totalLength
        }
        const buf = Buffer.allocUnsafe(len)
        let offset = 0
        for (let i = 0; i < list.length && offset < len; i++) {
            const item = list[i]
            const remaining = len - offset
            if (item.length <= remaining) {
                buf.set(item, offset)
                offset += item.length
            } else {
                buf.set(item.subarray(0, remaining), offset)
                offset = len
            }
        }
        if (offset < len) {
            buf.fill(0, offset, len)
        }
        return buf
    }

    write(string: string, offset?: any, length?: any, encoding?: any): number {
        return this._writeImpl(string, offset, length, encoding, false)
    }

    private _writeImpl(string: string, offset?: any, length?: any, encoding?: any, isShortcut: boolean = false): number {
        if (typeof string !== 'string') {
            const err: any = new TypeError('argument must be a string')
            err.code = 'ERR_INVALID_ARG_TYPE'
            throw err
        }
        const useIndexOutOfRange = isShortcut && (encoding === 'base64' || encoding === 'base64url' || encoding === 'hex' || encoding === 'ucs2')
        // Argument handling
        if (offset === undefined) {
            offset = 0
            length = this.length
            if (encoding === undefined) encoding = 'utf8'
        } else if (!isShortcut && length === undefined && typeof offset === 'string') {
            encoding = offset
            offset = 0
            length = this.length
        } else {
            validateNumber(offset, 'offset')
            if (!isShortcut) {
                if (!Number.isInteger(offset)) errOutOfRange('offset', 'an integer', offset)
                if (offset < 0 || offset > this.length) errOutOfRange('offset', `>= 0 && <= ${this.length}`, offset)
            } else {
                offset = Math.trunc(offset)
                if (offset < 0) {
                    const err: any = new RangeError(useIndexOutOfRange ? 'Index out of range' : '"offset" is outside of buffer bounds')
                    err.code = useIndexOutOfRange ? 'ERR_OUT_OF_RANGE' : 'ERR_BUFFER_OUT_OF_BOUNDS'
                    throw err
                }
                if (offset > this.length) {
                    const err: any = new RangeError('"offset" is outside of buffer bounds')
                    err.code = 'ERR_BUFFER_OUT_OF_BOUNDS'
                    throw err
                }
            }
            if (length === undefined) {
                length = this.length - offset
                if (encoding === undefined) encoding = 'utf8'
            } else if (!isShortcut && typeof length === 'string') {
                encoding = length
                length = this.length - offset
            } else {
                validateNumber(length, 'length')
                if (!isShortcut) {
                    if (!Number.isInteger(length)) errOutOfRange('length', 'an integer', length)
                    if (length < 0 || length > this.length) errOutOfRange('length', `>= 0 && <= ${this.length}`, length)
                } else {
                    length = Math.trunc(length)
                    if (length < 0) {
                        const err: any = new RangeError(useIndexOutOfRange ? 'Index out of range' : '"length" is outside of buffer bounds')
                        err.code = useIndexOutOfRange ? 'ERR_OUT_OF_RANGE' : 'ERR_BUFFER_OUT_OF_BOUNDS'
                        throw err
                    }
                }
                if (encoding === undefined) encoding = 'utf8'
            }
        }

        const remaining = this.length - offset
        if (length > remaining) length = remaining

        // issue #3: In `write`, empty string and `null` default to utf8 (Node does not throw on
        // `write('a','')` or `write('a',0,1,null)`); only other unknown values throw (`5` / `true` / `'nope'`).
        let enc: any = encoding
        if (enc === undefined || enc === null || enc === '') {
            enc = 'utf8'
        } else {
            if (!Buffer.isEncoding(enc)) throwUnknownEncoding(enc)
            enc = Buffer._normalizeEncoding(enc)
        }

        if (length === 0) return 0
        if (enc === 'utf8') {
            let byteCount = 0
            let cutIdx = 0
            for (let i = 0; i < string.length; ) {
                const cp = string.codePointAt(i)!
                const charLen = cp <= 0x7f ? 1 : cp <= 0x7ff ? 2 : cp <= 0xffff ? 3 : 4
                if (byteCount + charLen > length) break
                byteCount += charLen
                i += cp > 0xffff ? 2 : 1
                cutIdx = i
            }
            if (cutIdx === 0) return 0
            if (cutIdx < string.length) string = string.slice(0, cutIdx)
        }
        return getNative().write(this.buffer as ArrayBuffer, string, this.byteOffset + (offset as number), length as number, enc)
    }

    toString(encoding?: string, start?: number, end?: number): string {
        let s = start === undefined ? 0 : Number(start)
        let e = end === undefined ? this.length : Number(end)
        if (Number.isNaN(s) || s < 0) s = 0
        else s = Math.trunc(s)
        if (Number.isNaN(e) || e > this.length) e = this.length
        else e = Math.trunc(e)
        if (s >= e) return ''

        if (encoding === undefined) encoding = 'utf8'
        // issue #3: `toString` follows Node's `getEncoding`, where empty string is also treated as unknown
        // (`buf.toString('')` throws `Unknown encoding: `); non-strings also throw using their String value.
        // ⚠️ Validation must occur after the empty range early-return above: Node normalizes start/end first,
        // returning `''` immediately for an empty buffer or empty slice before checking encoding.
        // Thus `Buffer.alloc(0).toString('nope')` returns `''` in Node rather than throwing.
        else if (!Buffer.isEncoding(encoding)) throwUnknownEncoding(encoding)

        return getNative().decode(this.buffer as ArrayBuffer, this.byteOffset + s, e - s, Buffer._normalizeEncoding(encoding))
    }

    indexOf(value: string | number | Uint8Array, byteOffset?: any, encoding?: string): number {
        if (typeof byteOffset === 'string') {
            encoding = byteOffset
            byteOffset = 0
        }
        let offset = byteOffset === undefined ? 0 : Number(byteOffset)
        if (Number.isNaN(offset)) offset = 0
        else offset = Math.trunc(offset)
        if (offset < 0) {
            offset = this.length + offset
            if (offset < 0) offset = 0
        }

        if (typeof value === 'string') {
            // issue #3: Encoding validation only applies to string needles (Node does not throw on `indexOf(97, 0, 'nope')`);
            // string needles follow `getEncoding` where empty string is also treated as unknown.
            if (encoding !== undefined && !Buffer.isEncoding(encoding)) throwUnknownEncoding(encoding)
            const needle = Buffer.from(value, encoding)
            if (needle.length === 0) return Math.min(offset, this.length)
            if (offset >= this.length) return -1
            return getNative().indexOfBuffer(this.buffer as ArrayBuffer, needle.buffer as ArrayBuffer, offset, this.length)
        }
        if (value instanceof Uint8Array) {
            if (value.length === 0) return Math.min(offset, this.length)
            if (offset >= this.length) return -1
            return getNative().indexOfBuffer(this.buffer as ArrayBuffer, value.buffer as ArrayBuffer, offset, this.length)
        }
        if (typeof value === 'number') {
            if (offset >= this.length) return -1
            return getNative().indexOf(this.buffer as ArrayBuffer, value & 0xff, offset, this.length)
        }
        errInvalidArgType('value', 'one of type number or string or an instance of Buffer or Uint8Array', value)
    }

    lastIndexOf(value: string | number | Uint8Array, byteOffset?: any, encoding?: string): number {
        if (typeof byteOffset === 'string') {
            encoding = byteOffset
            byteOffset = undefined
        }
        let offset: number
        if (byteOffset === undefined) {
            offset = this.length
        } else {
            offset = Number(byteOffset)
            if (Number.isNaN(offset)) {
                offset = this.length
            } else {
                offset = Math.trunc(offset)
                if (offset < 0) offset = this.length + offset
                if (offset > this.length) offset = this.length
            }
        }

        if (typeof value === 'string') {
            // issue #3: Same as `indexOf` — validates encoding only for string needles; empty string is also unknown.
            if (encoding !== undefined && !Buffer.isEncoding(encoding)) throwUnknownEncoding(encoding)
            const needle = Buffer.from(value, encoding)
            if (offset < 0) return -1
            if (needle.length === 0) return Math.min(offset, this.length)
            const limit = Math.min(this.length, offset + needle.length)
            return getNative().lastIndexOfBuffer(this.buffer as ArrayBuffer, needle.buffer as ArrayBuffer, 0, limit)
        }
        if (value instanceof Uint8Array) {
            if (offset < 0) return -1
            if (value.length === 0) return Math.min(offset, this.length)
            const limit = Math.min(this.length, offset + value.length)
            return getNative().lastIndexOfBuffer(this.buffer as ArrayBuffer, value.buffer as ArrayBuffer, 0, limit)
        }
        if (typeof value === 'number') {
            if (offset < 0) return -1
            const limit = Math.min(this.length, offset + 1)
            return getNative().lastIndexOfByte(this.buffer as ArrayBuffer, value & 0xff, 0, limit)
        }
        errInvalidArgType('value', 'one of type number or string or an instance of Buffer or Uint8Array', value)
    }

    includes(value: string | number | Buffer | Uint8Array, byteOffset?: number, encoding?: string): boolean {
        return this.indexOf(value, byteOffset, encoding) !== -1
    }

    fill(value: string | Buffer | number | Uint8Array, offset?: any, end?: any, encoding?: string): this {
        // Handle argument shifting
        if (typeof offset === 'string') {
            encoding = offset
            offset = 0
            end = this.length
        } else if (typeof end === 'string') {
            encoding = end
            end = this.length
        }

        if (offset === undefined) offset = 0
        if (end === undefined) end = this.length

        offset = Number(offset)
        end = Number(end)
        if (Number.isNaN(offset)) offset = 0
        if (Number.isNaN(end)) end = 0
        if (offset < 0 || offset > 9007199254740991) {
            errOutOfRange('offset', '>= 0 && <= 9007199254740991', offset)
        }
        if (end < 0 || end > this.length) {
            errOutOfRange('end', `>= 0 && <= ${this.length}`, end)
        }

        const len = end - offset
        if (len <= 0) return this

        if (typeof value === 'number') {
            getNative().fill(this.buffer as ArrayBuffer, value & 0xff, this.byteOffset + offset, len)
            return this
        }

        if (typeof value === 'string') {
            if (encoding !== undefined && typeof encoding === 'string' && encoding.length > 0 && !Buffer.isEncoding(encoding)) {
                throwUnknownEncoding(encoding)
            }
            const enc = (typeof encoding === 'string' && encoding.length > 0) ? Buffer._normalizeEncoding(encoding) : 'utf8'
            const valBuf = Buffer.from(value, enc)
            if (valBuf.length === 0) {
                if (value.length > 0 && enc === 'hex') {
                    errInvalidArgValue('value', value)
                }
                getNative().fill(this.buffer as ArrayBuffer, 0, this.byteOffset + offset, len)
                return this
            }
            getNative().fillBuffer(this.buffer as ArrayBuffer, valBuf.buffer as ArrayBuffer, this.byteOffset + offset, len)
            return this
        }

        if (value instanceof Uint8Array) {
            if (value.length === 0) {
                errInvalidArgValue('value', value)
            }
            getNative().fillBuffer(this.buffer as ArrayBuffer, value.buffer as ArrayBuffer, this.byteOffset + offset, len)
            return this
        }

        // Node coerces other primitives (e.g. boolean true -> 1, false -> 0, null -> 0) via ToUint32 & 0xff
        getNative().fill(this.buffer as ArrayBuffer, (Number(value) || 0) & 0xff, this.byteOffset + offset, len)
        return this
    }

    compare(target: Uint8Array, targetStart?: number, targetEnd?: number, sourceStart?: number, sourceEnd?: number): number {
        if (!(target instanceof Uint8Array)) {
            errInvalidArgType('target', 'an instance of Buffer or Uint8Array', target)
        }
        if (targetStart === undefined) targetStart = 0
        else if (targetStart < 0 || targetStart > 9007199254740991) errOutOfRange('targetStart', '>= 0 && <= 9007199254740991', targetStart)
        if (targetEnd === undefined) targetEnd = target.length
        else if (targetEnd < 0 || targetEnd > target.length) errOutOfRange('targetEnd', `>= 0 && <= ${target.length}`, targetEnd)
        if (sourceStart === undefined) sourceStart = 0
        else if (sourceStart < 0 || sourceStart > 9007199254740991) errOutOfRange('sourceStart', '>= 0 && <= 9007199254740991', sourceStart)
        if (sourceEnd === undefined) sourceEnd = this.length
        else if (sourceEnd < 0 || sourceEnd > this.length) errOutOfRange('sourceEnd', `>= 0 && <= ${this.length}`, sourceEnd)

        if (sourceStart >= sourceEnd) return targetStart >= targetEnd ? 0 : -1
        if (targetStart >= targetEnd) return 1

        return getNative().compare(
            this.buffer as ArrayBuffer, this.byteOffset + sourceStart, sourceEnd - sourceStart,
            target.buffer as ArrayBuffer, target.byteOffset + targetStart, targetEnd - targetStart
        )
    }

    slice(start?: number, end?: number): Buffer {
        // Uint8Array.prototype.slice returns a copy (new buffer).
        // Buffer.prototype.slice (legacy) returned a view.
        // Buffer.prototype.subarray returns a view.
        // In Node.js Buffer.slice is deprecated and acts like subarray? No, Buffer.slice returns a view (unlike Uint8Array.slice which returns copy).
        // Wait, Node Buffer.slice returns a NEW Buffer that references the SAME memory.
        // But Uint8Array.prototype.slice returns a COPY.
        // So we should override slice to return a view (subarray behavior) but wrapped in Buffer?
        // Actually Node documentation says: "The Buffer.prototype.slice() method is deprecated... use subarray() instead."
        // BUT for compatibility, often libs expect slice to duplicate memory? No, Buffer.slice(start, end) shares memory. 
        // Uint8Array.prototype.slice(start, end) copies memory.
        // So we should override slice to be compatible with Node behavior (view), OR standard Uint8Array behavior (copy).
        // Node's `slice` shares memory. `Uint8Array`'s `slice` copies. This is a conflict.
        // Let's implement `subarray` which returns a Buffer view.

        const sub = this.subarray(start, end)
        // sub is Uint8Array. We need to cast it to Buffer.
        // We can use Object.setPrototypeOf or just new Buffer via constructor that takes Uint8Array 
        // but that constructor usually copies?
        // `new Buffer(uint8Array)` copies.
        // We need `new Buffer(arrayBuffer, byteOffset, length)`.
        return new Buffer(sub.buffer as ArrayBuffer, sub.byteOffset, sub.byteLength)
    }

    subarray(begin?: number, end?: number): Buffer {
        const sub = super.subarray(begin, end)
        // Ensure we return a Buffer, not just a Uint8Array
        if (sub instanceof Buffer) return sub

        // Wrap the Uint8Array's memory view into a new Buffer
        // Note: new Buffer(arrayBuffer, byteOffset, length) creates a view
        return new Buffer(sub.buffer as ArrayBuffer, sub.byteOffset, sub.byteLength)
    }
    // ================== Read Methods ==================

    readInt8(offset: number = 0): number {
        offset = validateOffset(offset, 1, this.length)
        return new DataView(this.buffer, this.byteOffset, this.byteLength).getInt8(offset)
    }

    readUInt8(offset: number = 0): number {
        offset = validateOffset(offset, 1, this.length)
        return new DataView(this.buffer, this.byteOffset, this.byteLength).getUint8(offset)
    }

    readInt16LE(offset: number = 0): number {
        offset = validateOffset(offset, 2, this.length)
        return new DataView(this.buffer, this.byteOffset, this.byteLength).getInt16(offset, true)
    }

    readInt16BE(offset: number = 0): number {
        offset = validateOffset(offset, 2, this.length)
        return new DataView(this.buffer, this.byteOffset, this.byteLength).getInt16(offset, false)
    }

    readUInt16LE(offset: number = 0): number {
        offset = validateOffset(offset, 2, this.length)
        return new DataView(this.buffer, this.byteOffset, this.byteLength).getUint16(offset, true)
    }

    readUInt16BE(offset: number = 0): number {
        offset = validateOffset(offset, 2, this.length)
        return new DataView(this.buffer, this.byteOffset, this.byteLength).getUint16(offset, false)
    }

    readInt32LE(offset: number = 0): number {
        offset = validateOffset(offset, 4, this.length)
        return new DataView(this.buffer, this.byteOffset, this.byteLength).getInt32(offset, true)
    }

    readInt32BE(offset: number = 0): number {
        offset = validateOffset(offset, 4, this.length)
        return new DataView(this.buffer, this.byteOffset, this.byteLength).getInt32(offset, false)
    }

    readUInt32LE(offset: number = 0): number {
        offset = validateOffset(offset, 4, this.length)
        return new DataView(this.buffer, this.byteOffset, this.byteLength).getUint32(offset, true)
    }

    readUInt32BE(offset: number = 0): number {
        offset = validateOffset(offset, 4, this.length)
        return new DataView(this.buffer, this.byteOffset, this.byteLength).getUint32(offset, false)
    }

    readBigInt64LE(offset: number = 0): bigint {
        offset = validateOffset(offset, 8, this.length)
        return new DataView(this.buffer, this.byteOffset, this.byteLength).getBigInt64(offset, true)
    }

    readBigInt64BE(offset: number = 0): bigint {
        offset = validateOffset(offset, 8, this.length)
        return new DataView(this.buffer, this.byteOffset, this.byteLength).getBigInt64(offset, false)
    }

    readBigUInt64LE(offset: number = 0): bigint {
        offset = validateOffset(offset, 8, this.length)
        return new DataView(this.buffer, this.byteOffset, this.byteLength).getBigUint64(offset, true)
    }

    readBigUInt64BE(offset: number = 0): bigint {
        offset = validateOffset(offset, 8, this.length)
        return new DataView(this.buffer, this.byteOffset, this.byteLength).getBigUint64(offset, false)
    }

    readFloatLE(offset: number = 0): number {
        offset = validateOffset(offset, 4, this.length)
        return new DataView(this.buffer, this.byteOffset, this.byteLength).getFloat32(offset, true)
    }

    readFloatBE(offset: number = 0): number {
        offset = validateOffset(offset, 4, this.length)
        return new DataView(this.buffer, this.byteOffset, this.byteLength).getFloat32(offset, false)
    }

    readDoubleLE(offset: number = 0): number {
        offset = validateOffset(offset, 8, this.length)
        return new DataView(this.buffer, this.byteOffset, this.byteLength).getFloat64(offset, true)
    }

    readDoubleBE(offset: number = 0): number {
        offset = validateOffset(offset, 8, this.length)
        return new DataView(this.buffer, this.byteOffset, this.byteLength).getFloat64(offset, false)
    }

    readIntLE(offset: number, byteLength: number): number {
        byteLength = validateByteLength(byteLength)
        offset = validateOffset(offset, byteLength, this.length)

        let val = this[offset]
        let mul = 1
        let i = 0
        while (++i < byteLength && (mul *= 0x100)) {
            val += this[offset + i] * mul
        }
        mul *= 0x80
        if (val >= mul) val -= Math.pow(2, 8 * byteLength)
        return val
    }

    readIntBE(offset: number, byteLength: number): number {
        byteLength = validateByteLength(byteLength)
        offset = validateOffset(offset, byteLength, this.length)

        let i = byteLength
        let mul = 1
        let val = this[offset + --i]
        while (i > 0 && (mul *= 0x100)) {
            val += this[offset + --i] * mul
        }
        mul *= 0x80
        if (val >= mul) val -= Math.pow(2, 8 * byteLength)
        return val
    }

    readUIntLE(offset: number, byteLength: number): number {
        byteLength = validateByteLength(byteLength)
        offset = validateOffset(offset, byteLength, this.length)

        let val = this[offset]
        let mul = 1
        let i = 0
        while (++i < byteLength && (mul *= 0x100)) {
            val += this[offset + i] * mul
        }
        return val
    }

    readUIntBE(offset: number, byteLength: number): number {
        byteLength = validateByteLength(byteLength)
        offset = validateOffset(offset, byteLength, this.length)

        let i = byteLength
        let mul = 1
        let val = this[offset + --i]
        while (i > 0 && (mul *= 0x100)) {
            val += this[offset + --i] * mul
        }
        return val
    }
    // ================== Write Methods ==================

    writeInt8(value: number, offset: number = 0): number {
        validateInt(value, 'value', -0x80, 0x7f)
        offset = validateOffset(offset, 1, this.length)
        new DataView(this.buffer, this.byteOffset, this.byteLength).setInt8(offset, value)
        return offset + 1
    }

    writeUInt8(value: number, offset: number = 0): number {
        validateInt(value, 'value', 0, 0xff)
        offset = validateOffset(offset, 1, this.length)
        new DataView(this.buffer, this.byteOffset, this.byteLength).setUint8(offset, value)
        return offset + 1
    }

    writeInt16LE(value: number, offset: number = 0): number {
        validateInt(value, 'value', -0x8000, 0x7fff)
        offset = validateOffset(offset, 2, this.length)
        new DataView(this.buffer, this.byteOffset, this.byteLength).setInt16(offset, value, true)
        return offset + 2
    }

    writeInt16BE(value: number, offset: number = 0): number {
        validateInt(value, 'value', -0x8000, 0x7fff)
        offset = validateOffset(offset, 2, this.length)
        new DataView(this.buffer, this.byteOffset, this.byteLength).setInt16(offset, value, false)
        return offset + 2
    }

    writeUInt16LE(value: number, offset: number = 0): number {
        validateInt(value, 'value', 0, 0xffff)
        offset = validateOffset(offset, 2, this.length)
        new DataView(this.buffer, this.byteOffset, this.byteLength).setUint16(offset, value, true)
        return offset + 2
    }

    writeUInt16BE(value: number, offset: number = 0): number {
        validateInt(value, 'value', 0, 0xffff)
        offset = validateOffset(offset, 2, this.length)
        new DataView(this.buffer, this.byteOffset, this.byteLength).setUint16(offset, value, false)
        return offset + 2
    }

    writeInt32LE(value: number, offset: number = 0): number {
        validateInt(value, 'value', -0x80000000, 0x7fffffff)
        offset = validateOffset(offset, 4, this.length)
        new DataView(this.buffer, this.byteOffset, this.byteLength).setInt32(offset, value, true)
        return offset + 4
    }

    writeInt32BE(value: number, offset: number = 0): number {
        validateInt(value, 'value', -0x80000000, 0x7fffffff)
        offset = validateOffset(offset, 4, this.length)
        new DataView(this.buffer, this.byteOffset, this.byteLength).setInt32(offset, value, false)
        return offset + 4
    }

    writeUInt32LE(value: number, offset: number = 0): number {
        validateInt(value, 'value', 0, 0xffffffff)
        offset = validateOffset(offset, 4, this.length)
        new DataView(this.buffer, this.byteOffset, this.byteLength).setUint32(offset, value, true)
        return offset + 4
    }

    writeUInt32BE(value: number, offset: number = 0): number {
        validateInt(value, 'value', 0, 0xffffffff)
        offset = validateOffset(offset, 4, this.length)
        new DataView(this.buffer, this.byteOffset, this.byteLength).setUint32(offset, value, false)
        return offset + 4
    }

    writeBigInt64LE(value: bigint, offset: number = 0): number {
        validateBigInt(value, 'value', -(2n ** 63n), (2n ** 63n) - 1n)
        offset = validateOffset(offset, 8, this.length)
        new DataView(this.buffer, this.byteOffset, this.byteLength).setBigInt64(offset, value, true)
        return offset + 8
    }

    writeBigInt64BE(value: bigint, offset: number = 0): number {
        validateBigInt(value, 'value', -(2n ** 63n), (2n ** 63n) - 1n)
        offset = validateOffset(offset, 8, this.length)
        new DataView(this.buffer, this.byteOffset, this.byteLength).setBigInt64(offset, value, false)
        return offset + 8
    }

    writeBigUInt64LE(value: bigint, offset: number = 0): number {
        validateBigInt(value, 'value', 0n, (2n ** 64n) - 1n)
        offset = validateOffset(offset, 8, this.length)
        new DataView(this.buffer, this.byteOffset, this.byteLength).setBigUint64(offset, value, true)
        return offset + 8
    }

    writeBigUInt64BE(value: bigint, offset: number = 0): number {
        validateBigInt(value, 'value', 0n, (2n ** 64n) - 1n)
        offset = validateOffset(offset, 8, this.length)
        new DataView(this.buffer, this.byteOffset, this.byteLength).setBigUint64(offset, value, false)
        return offset + 8
    }

    writeFloatLE(value: number, offset: number = 0): number {
        offset = validateOffset(offset, 4, this.length)
        new DataView(this.buffer, this.byteOffset, this.byteLength).setFloat32(offset, +value, true)
        return offset + 4
    }

    writeFloatBE(value: number, offset: number = 0): number {
        offset = validateOffset(offset, 4, this.length)
        new DataView(this.buffer, this.byteOffset, this.byteLength).setFloat32(offset, +value, false)
        return offset + 4
    }

    writeDoubleLE(value: number, offset: number = 0): number {
        offset = validateOffset(offset, 8, this.length)
        new DataView(this.buffer, this.byteOffset, this.byteLength).setFloat64(offset, +value, true)
        return offset + 8
    }

    writeDoubleBE(value: number, offset: number = 0): number {
        offset = validateOffset(offset, 8, this.length)
        new DataView(this.buffer, this.byteOffset, this.byteLength).setFloat64(offset, +value, false)
        return offset + 8
    }

    writeIntLE(value: number, offset: number, byteLength: number): number {
        byteLength = validateByteLength(byteLength)
        const limit = Math.pow(2, 8 * byteLength - 1)
        validateInt(value, 'value', -limit, limit - 1)
        offset = validateOffset(offset, byteLength, this.length)

        let i = 0
        let mul = 1
        let sub = 0
        this[offset] = value & 0xFF
        while (++i < byteLength && (mul *= 0x100)) {
            if (value < 0 && sub === 0 && this[offset + i - 1] !== 0) {
                sub = 1
            }
            this[offset + i] = ((value / mul) >> 0) - sub & 0xFF
        }
        return offset + byteLength
    }

    writeIntBE(value: number, offset: number, byteLength: number): number {
        byteLength = validateByteLength(byteLength)
        const limit = Math.pow(2, 8 * byteLength - 1)
        validateInt(value, 'value', -limit, limit - 1)
        offset = validateOffset(offset, byteLength, this.length)

        let i = byteLength - 1
        let mul = 1
        let sub = 0
        this[offset + i] = value & 0xFF
        while (--i >= 0 && (mul *= 0x100)) {
            if (value < 0 && sub === 0 && this[offset + i + 1] !== 0) {
                sub = 1
            }
            this[offset + i] = ((value / mul) >> 0) - sub & 0xFF
        }
        return offset + byteLength
    }

    writeUIntLE(value: number, offset: number, byteLength: number): number {
        byteLength = validateByteLength(byteLength)
        validateInt(value, 'value', 0, Math.pow(2, 8 * byteLength) - 1)
        offset = validateOffset(offset, byteLength, this.length)

        let i = 0
        let mul = 1
        this[offset] = value & 0xFF
        while (++i < byteLength && (mul *= 0x100)) {
            this[offset + i] = (value / mul) & 0xFF
        }
        return offset + byteLength
    }

    writeUIntBE(value: number, offset: number, byteLength: number): number {
        byteLength = validateByteLength(byteLength)
        validateInt(value, 'value', 0, Math.pow(2, 8 * byteLength) - 1)
        offset = validateOffset(offset, byteLength, this.length)

        let i = byteLength - 1
        let mul = 1
        this[offset + i] = value & 0xFF
        while (--i >= 0 && (mul *= 0x100)) {
            this[offset + i] = (value / mul) & 0xFF
        }
        return offset + byteLength
    }

    // ================== Encoding Slice / Write Shortcuts ==================

    private _sliceEncoding(enc: string, start?: number, end?: number): string {
        const s = start === undefined ? 0 : Number(start)
        const e = end === undefined ? this.length : Number(end)
        if (s < 0 || e < 0 || s > this.length || e > this.length) {
            const err: any = new RangeError('Index out of range')
            err.code = 'ERR_OUT_OF_RANGE'
            throw err
        }
        return this.toString(enc, s, e)
    }

    utf8Slice(start?: number, end?: number): string { return this._sliceEncoding('utf8', start, end) }
    asciiSlice(start?: number, end?: number): string { return this._sliceEncoding('ascii', start, end) }
    latin1Slice(start?: number, end?: number): string { return this._sliceEncoding('latin1', start, end) }
    hexSlice(start?: number, end?: number): string { return this._sliceEncoding('hex', start, end) }
    base64Slice(start?: number, end?: number): string { return this._sliceEncoding('base64', start, end) }
    base64urlSlice(start?: number, end?: number): string { return this._sliceEncoding('base64url', start, end) }
    ucs2Slice(start?: number, end?: number): string { return this._sliceEncoding('ucs2', start, end) }

    utf8Write(string: string, offset?: any, length?: any): number { return this._writeImpl(string, offset === undefined ? 0 : Number(offset), length === undefined ? undefined : Number(length), 'utf8', true) }
    asciiWrite(string: string, offset?: any, length?: any): number { return this._writeImpl(string, offset === undefined ? 0 : Number(offset), length === undefined ? undefined : Number(length), 'ascii', true) }
    latin1Write(string: string, offset?: any, length?: any): number { return this._writeImpl(string, offset === undefined ? 0 : Number(offset), length === undefined ? undefined : Number(length), 'latin1', true) }
    hexWrite(string: string, offset?: any, length?: any): number { return this._writeImpl(string, offset === undefined ? 0 : Number(offset), length === undefined ? undefined : Number(length), 'hex', true) }
    base64Write(string: string, offset?: any, length?: any): number { return this._writeImpl(string, offset === undefined ? 0 : Number(offset), length === undefined ? undefined : Number(length), 'base64', true) }
    base64urlWrite(string: string, offset?: any, length?: any): number { return this._writeImpl(string, offset === undefined ? 0 : Number(offset), length === undefined ? undefined : Number(length), 'base64url', true) }
    ucs2Write(string: string, offset?: any, length?: any): number { return this._writeImpl(string, offset === undefined ? 0 : Number(offset), length === undefined ? undefined : Number(length), 'ucs2', true) }

    // ================== Lowercase Uint Aliases (Node.js) ==================

    readUint8(offset?: number): number { return this.readUInt8(offset) }
    readUint16LE(offset?: number): number { return this.readUInt16LE(offset) }
    readUint16BE(offset?: number): number { return this.readUInt16BE(offset) }
    readUint32LE(offset?: number): number { return this.readUInt32LE(offset) }
    readUint32BE(offset?: number): number { return this.readUInt32BE(offset) }
    readBigUint64LE(offset?: number): bigint { return this.readBigUInt64LE(offset) }
    readBigUint64BE(offset?: number): bigint { return this.readBigUInt64BE(offset) }
    readUintLE(offset: number, byteLength: number): number { return this.readUIntLE(offset, byteLength) }
    readUintBE(offset: number, byteLength: number): number { return this.readUIntBE(offset, byteLength) }

    writeUint8(value: number, offset?: number): number { return this.writeUInt8(value, offset) }
    writeUint16LE(value: number, offset?: number): number { return this.writeUInt16LE(value, offset) }
    writeUint16BE(value: number, offset?: number): number { return this.writeUInt16BE(value, offset) }
    writeUint32LE(value: number, offset?: number): number { return this.writeUInt32LE(value, offset) }
    writeUint32BE(value: number, offset?: number): number { return this.writeUInt32BE(value, offset) }
    writeBigUint64LE(value: bigint, offset?: number): number { return this.writeBigUInt64LE(value, offset) }
    writeBigUint64BE(value: bigint, offset?: number): number { return this.writeBigUInt64BE(value, offset) }
    writeUintLE(value: number, offset: number, byteLength: number): number { return this.writeUIntLE(value, offset, byteLength) }
    writeUintBE(value: number, offset: number, byteLength: number): number { return this.writeUIntBE(value, offset, byteLength) }
    // ================== Utils ==================
    toJSON(): { type: 'Buffer', data: number[] } {
        return {
            type: 'Buffer',
            data: Array.from(this)
        }
    }

    inspect(): string {
        const selfLen = this.length
        if (typeof this.hexSlice !== 'function') {
            throw new TypeError('this.hexSlice is not a function')
        }
        let str = ''
        const max = 50 // Default max bytes to inspect
        const len = Math.min(selfLen, max)
        for (let i = 0; i < len; i++) {
            if (i > 0) str += ' '
            str += this[i].toString(16).padStart(2, '0')
        }
        if (selfLen > max) str += ' ... ' + (selfLen - max) + ' more bytes'
        return '<Buffer ' + str + '>'
    }

    [Symbol.for('nodejs.util.inspect.custom')]() {
        return this.inspect()
    }

    static isEncoding(encoding: string): boolean {
        if (typeof encoding !== 'string') return false

        // Fast path for common lowercase encodings (avoids toLowerCase() allocation)
        switch (encoding) {
            case 'utf8':
            case 'utf-8':
            case 'hex':
            case 'base64':
            case 'latin1':
            case 'binary':
            case 'ascii':
            case 'utf16le':
            case 'ucs2':
            case 'base64url':
                return true
        }

        // Fallback for case-insensitive and rarer aliases
        switch (encoding.toLowerCase()) {
            case 'utf8':
            case 'utf-8':
            case 'hex':
            case 'base64':
            case 'base64url':
            case 'latin1':
            case 'binary':
            case 'ascii':
            case 'utf16le':
            case 'utf-16le':
            case 'ucs2':
            case 'ucs-2':
                return true
            default:
                return false
        }
    }

    private static _normalizeEncoding(enc: string): string {
        const encoding = enc.toLowerCase()
        switch (encoding) {
            case 'utf8':
            case 'utf-8':
                return 'utf8'
            case 'ucs2':
            case 'ucs-2':
            case 'utf16le':
            case 'utf-16le':
                return 'utf16le'
            case 'latin1':
            case 'binary':
                return 'latin1'
            case 'base64':
                return 'base64'
            case 'base64url':
                return 'base64url'
            case 'hex':
                return 'hex'
            case 'ascii':
                return 'ascii'
            default:
                return encoding
        }
    }

    swap16(): Buffer {
        const len = this.length
        if (len % 2 !== 0) {
            const err: any = new RangeError('Buffer size must be a multiple of 16-bits')
            err.code = 'ERR_INVALID_BUFFER_SIZE'
            throw err
        }
        for (let i = 0; i < len; i += 2) {
            const v = this[i]
            this[i] = this[i + 1]
            this[i + 1] = v
        }
        return this
    }

    swap32(): Buffer {
        const len = this.length
        if (len % 4 !== 0) {
            const err: any = new RangeError('Buffer size must be a multiple of 32-bits')
            err.code = 'ERR_INVALID_BUFFER_SIZE'
            throw err
        }
        for (let i = 0; i < len; i += 4) {
            const v0 = this[i]; const v1 = this[i + 1]; const v2 = this[i + 2]; const v3 = this[i + 3];
            this[i] = v3; this[i + 1] = v2; this[i + 2] = v1; this[i + 3] = v0;
        }
        return this
    }

    swap64(): Buffer {
        const len = this.length
        if (len % 8 !== 0) {
            const err: any = new RangeError('Buffer size must be a multiple of 64-bits')
            err.code = 'ERR_INVALID_BUFFER_SIZE'
            throw err
        }
        for (let i = 0; i < len; i += 8) {
            const v0 = this[i]; const v1 = this[i + 1]; const v2 = this[i + 2]; const v3 = this[i + 3];
            const v4 = this[i + 4]; const v5 = this[i + 5]; const v6 = this[i + 6]; const v7 = this[i + 7];
            this[i] = v7; this[i + 1] = v6; this[i + 2] = v5; this[i + 3] = v4;
            this[i + 4] = v3; this[i + 5] = v2; this[i + 6] = v1; this[i + 7] = v0;
        }
        return this
    }

    copy(target: Uint8Array, targetStart?: number, sourceStart?: number, sourceEnd?: number): number {
        if (!(target instanceof Uint8Array)) {
            errInvalidArgType('target', 'an instance of Buffer or Uint8Array', target)
        }
        if (targetStart === undefined) targetStart = 0
        else if (targetStart < 0) errOutOfRange('targetStart', '>= 0', targetStart)
        if (sourceStart === undefined) sourceStart = 0
        else if (sourceStart < 0) errOutOfRange('sourceStart', `>= 0 && <= ${this.length}`, sourceStart)
        if (sourceEnd === undefined) sourceEnd = this.length
        else if (sourceEnd < 0) errOutOfRange('sourceEnd', '>= 0', sourceEnd)

        if (targetStart >= target.length) return 0
        if (sourceStart >= sourceEnd || sourceStart >= this.length) return 0
        if (sourceEnd > this.length) sourceEnd = this.length

        let len = sourceEnd - sourceStart
        if (target.length - targetStart < len) {
            len = target.length - targetStart
        }

        target.set(this.subarray(sourceStart, sourceStart + len), targetStart)
        return len
    }
}

export type Buffer = BufferImpl
export const Buffer: typeof BufferImpl = new Proxy(BufferImpl, {
    apply(target, _thisArg, args) {
        return new (target as any)(...args)
    },
})

;(Buffer.prototype as any).constructor = Buffer
;(Buffer.prototype as any).toLocaleString = Buffer.prototype.toString
Buffer.prototype.readBigUint64BE = Buffer.prototype.readBigUInt64BE
Buffer.prototype.readBigUint64LE = Buffer.prototype.readBigUInt64LE
Buffer.prototype.writeBigUint64BE = Buffer.prototype.writeBigUInt64BE
Buffer.prototype.writeBigUint64LE = Buffer.prototype.writeBigUInt64LE

const kIsEncodingSymbol = Symbol('kIsEncodingSymbol')
;(Buffer as any)[kIsEncodingSymbol] = function isEncoding(encoding: any): boolean {
    return Buffer.isEncoding(encoding)
}

// ── Align static method enumerability with Node ────────────────────────────
//
// Node's `Buffer` is defined as a CJS function whose static methods are enumerable.
// In contrast, ES class static methods default to `enumerable: false`.
// While this seems like subtle metadata, `for...in`, `Object.keys`, `Object.assign`,
// and object spreads `{...x}` all iterate based on enumerability — and copying static
// members is very common across the npm ecosystem (e.g. `safer-buffer@2.1.2`).
//
// When non-enumerable, copying resulted in a nearly empty object, causing
// `require('safer-buffer').Buffer.isBuffer` to be undefined, breaking `iconv-lite@0.7.x`
// and Express 5's `express.json()`.
//
// In Node parity: `for (const k in Buffer) n++` enumerates 12 keys (was only 1: `poolSize`).
// Only modifies `enumerable: true`, preserving value/writable/configurable descriptors.
for (const key of Object.getOwnPropertyNames(Buffer)) {
    if (key === 'length' || key === 'name' || key === 'prototype' || key === 'arguments' || key === 'caller') continue
    const desc = Object.getOwnPropertyDescriptor(Buffer, key)
    if (desc && !desc.enumerable && desc.configurable) {
        try {
            Object.defineProperty(Buffer, key, { ...desc, enumerable: true })
        } catch {
            // Ignore if engine restricts property reconfiguration
        }
    }
}

