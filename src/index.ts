import { Buffer } from './Buffer'
export { Buffer } from './Buffer'
export * from './utils'

export const INSPECT_MAX_BYTES = 50
export const kMaxLength = 2147483647
export const kStringMaxLength = 536870888

export const constants = {
    MAX_LENGTH: kMaxLength,
    MAX_STRING_LENGTH: kStringMaxLength
}

export function SlowBuffer(length: number): Buffer {
    if (typeof length !== 'number') {
        const err: any = new TypeError(`The "size" argument must be of type number. Received ${length === null ? 'null' : typeof length}`)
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
SlowBuffer.prototype = Uint8Array.prototype

export default {
    get Buffer() { return Buffer },
    get constants() { return constants },
    get INSPECT_MAX_BYTES() { return INSPECT_MAX_BYTES },
    get kMaxLength() { return kMaxLength },
    get kStringMaxLength() { return kStringMaxLength },
    get SlowBuffer() { return SlowBuffer },
};
