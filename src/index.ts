import { Buffer } from './Buffer'
import * as utils from './utils'
export { Buffer } from './Buffer'
export * from './utils'

export const INSPECT_MAX_BYTES = 50
export const kMaxLength = 2147483647
export const kStringMaxLength = 536870888

export const constants = {
    MAX_LENGTH: kMaxLength,
    MAX_STRING_LENGTH: kStringMaxLength
}

export const Blob: any = (globalThis as any).Blob
export const File: any = (globalThis as any).File

const kInspectCustom = Symbol.for('nodejs.util.inspect.custom')
function wrapBlobMethod(proto: any, name: string, typeName: string, fn: any) {
    proto[name] = function (...args: any[]) {
        if (!this || typeof this !== 'object' || !(this instanceof Blob)) {
            const err: any = new TypeError(`Value of "this" must be of type ${typeName}`)
            err.code = 'ERR_INVALID_THIS'
            throw err
        }
        return fn.apply(this, args)
    }
}

if (Blob && Blob.prototype) {
    if (typeof Blob.prototype.bytes !== 'function') {
        Blob.prototype.bytes = async function bytes(): Promise<Uint8Array> {
            if (!this || typeof this !== 'object' || !(this instanceof Blob)) {
                const err: any = new TypeError('Value of "this" must be of type Blob')
                err.code = 'ERR_INVALID_THIS'
                throw err
            }
            return new Uint8Array(await this.arrayBuffer())
        }
    }
    for (const m of ['arrayBuffer', 'text', 'bytes', 'stream']) {
        if (typeof Blob.prototype[m] === 'function') {
            wrapBlobMethod(Blob.prototype, m, 'Blob', Blob.prototype[m])
        }
    }
    Blob.prototype[kInspectCustom] = function (depth: number, opts: any) {
        if (opts.depth === null ? false : depth < 0) return this
        const typeStr = this.type === undefined ? 'undefined' : `'${this.type}'`
        return `Blob { size: ${this.size}, type: ${typeStr} }`
    }
}
if (File && File.prototype) {
    File.prototype[kInspectCustom] = function (depth: number, opts: any) {
        if (!(this instanceof File)) {
            throw new TypeError('Cannot read private member #name from an object whose class did not declare it')
        }
        if (opts.depth === null ? false : depth < 0) return this
        const typeStr = this.type === undefined ? 'undefined' : `'${this.type}'`
        const nameStr = this.name === undefined ? 'undefined' : `'${this.name}'`
        return `File { size: ${this.size}, type: ${typeStr}, name: ${nameStr}, lastModified: ${this.lastModified} }`
    }
}

export function SlowBuffer(length: number): Buffer {
    if (typeof length !== 'number') {
        const rec = length === null ? 'null' : length === undefined ? 'undefined' : typeof length === 'string' ? `type string ('${length}')` : `type ${typeof length} (${String(length)})`
        const err: any = new TypeError(`The "size" argument must be of type number. Received ${rec}`)
        err.code = 'ERR_INVALID_ARG_TYPE'
        throw err
    }
    if (length < 0 || length > 9007199254740991 || Number.isNaN(length)) {
        const err: any = new RangeError(`The value of "size" is out of range. It must be >= 0 && <= 9007199254740991. Received ${length}`)
        err.code = 'ERR_OUT_OF_RANGE'
        throw err
    }
    return Buffer.allocUnsafeSlow(Math.trunc(length))
}
Object.setPrototypeOf(SlowBuffer.prototype, Buffer.prototype)

export default {
    get Buffer() { return Buffer },
    get constants() { return constants },
    get INSPECT_MAX_BYTES() { return INSPECT_MAX_BYTES },
    get kMaxLength() { return kMaxLength },
    get kStringMaxLength() { return kStringMaxLength },
    get SlowBuffer() { return SlowBuffer },
    get Blob() { return Blob },
    get File() { return File },
    get atob() { return utils.atob },
    get btoa() { return utils.btoa },
    get isAscii() { return utils.isAscii },
    get isUtf8() { return utils.isUtf8 },
    get transcode() { return utils.transcode },
    get resolveObjectURL() { return utils.resolveObjectURL },
};
