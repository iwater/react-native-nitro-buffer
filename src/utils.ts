import { Buffer } from './Buffer'

function formatReceived(value: any): string {
    if (value === null) return 'null'
    if (value === undefined) return 'undefined'
    const t = typeof value
    if (t === 'string') return `type string ('${value}')`
    if (t === 'object') {
        const ctor = value.constructor && value.constructor.name
        return ctor ? `an instance of ${ctor}` : 'an instance of Object'
    }
    return `type ${t} (${String(value)})`
}

function makeErr(Ctor: any, code: string, message: string): Error {
    const err: any = new Ctor(message)
    err.code = code
    return err
}

function makeInvalidCharacterError(message: string): Error {
    let err: any
    if (typeof (globalThis as any).DOMException === 'function') {
        err = new (globalThis as any).DOMException(message, 'InvalidCharacterError')
        try {
            Object.defineProperty(err, 'name', { value: 'InvalidCharacterError', enumerable: false, configurable: true, writable: true })
            Object.defineProperty(err, 'code', { value: 5, enumerable: false, configurable: true, writable: true })
            Object.defineProperty(err, 'message', { value: message, enumerable: false, configurable: true, writable: true })
        } catch (_) {}
        return err
    }
    err = new Error(message)
    Object.defineProperty(err, 'name', { value: 'InvalidCharacterError', enumerable: false, configurable: true, writable: true })
    Object.defineProperty(err, 'code', { value: 5, enumerable: false, configurable: true, writable: true })
    return err
}

export function atob(data: string): string {
    if (arguments.length === 0) {
        throw makeErr(TypeError, 'ERR_MISSING_ARGS', 'The "data" argument must be specified')
    }
    const str = String(data).replace(/[\t\n\f\r ]+/g, '')
    if (/[^A-Za-z0-9+/=]/.test(str)) {
        throw makeInvalidCharacterError('Invalid character')
    }
    if (str.length > 0 && str.replace(/=/g, '').length === 0) {
        throw makeInvalidCharacterError('Invalid character')
    }
    if (str.length % 4 === 1) {
        throw makeInvalidCharacterError('The string to be decoded is not correctly encoded.')
    }
    const eqIdx = str.indexOf('=')
    if (eqIdx !== -1 && (eqIdx < str.length - 2 || (eqIdx === str.length - 2 && str[str.length - 1] !== '='))) {
        throw makeInvalidCharacterError('Invalid character')
    }
    return Buffer.from(str, 'base64').toString('latin1')
}

export function btoa(data: string): string {
    if (arguments.length === 0) {
        throw makeErr(TypeError, 'ERR_MISSING_ARGS', 'The "data" argument must be specified')
    }
    const str = String(data)
    for (let i = 0; i < str.length; i++) {
        if (str.charCodeAt(i) > 0xff) {
            throw makeInvalidCharacterError('Invalid character')
        }
    }
    return Buffer.from(str, 'latin1').toString('base64')
}

export function isAscii(input: Buffer | Uint8Array | ArrayBuffer): boolean {
    if (!(input instanceof ArrayBuffer) && !ArrayBuffer.isView(input)) {
        throw makeErr(TypeError, 'ERR_INVALID_ARG_TYPE', `The "input" argument must be an instance of ArrayBuffer, Buffer, or TypedArray. Received ${formatReceived(input)}`)
    }
    const arr = input instanceof Uint8Array
        ? input
        : ArrayBuffer.isView(input)
            ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
            : new Uint8Array(input as ArrayBuffer)
    for (let i = 0; i < arr.length; i++) {
        if (arr[i] > 127) return false
    }
    return true
}

export function isUtf8(input: Buffer | Uint8Array | ArrayBuffer): boolean {
    if (!(input instanceof ArrayBuffer) && !ArrayBuffer.isView(input)) {
        throw makeErr(TypeError, 'ERR_INVALID_ARG_TYPE', `The "input" argument must be an instance of ArrayBuffer, Buffer, or TypedArray. Received ${formatReceived(input)}`)
    }
    const arr = input instanceof Uint8Array
        ? input
        : ArrayBuffer.isView(input)
            ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
            : new Uint8Array(input as ArrayBuffer)
    try {
        if (typeof TextDecoder !== 'undefined') {
            new TextDecoder('utf-8', { fatal: true }).decode(arr)
            return true
        }
    } catch (_) {
        return false
    }

    let i = 0
    const len = arr.length
    while (i < len) {
        const descriptor = arr[i]
        if (descriptor <= 127) {
            i++
            continue
        } else if ((descriptor & 0xE0) === 0xC0) {
            if (i + 1 >= len || (arr[i + 1] & 0xC0) !== 0x80) return false
            if ((descriptor & 0xFE) === 0xC0) return false
            i += 2
        } else if ((descriptor & 0xF0) === 0xE0) {
            if (i + 2 >= len || (arr[i + 1] & 0xC0) !== 0x80 || (arr[i + 2] & 0xC0) !== 0x80) return false
            if (descriptor === 0xE0 && (arr[i + 1] < 0xA0)) return false
            if (descriptor === 0xED && (arr[i + 1] >= 0xA0)) return false
            i += 3
        } else if ((descriptor & 0xF8) === 0xF0) {
            if (i + 3 >= len || (arr[i + 1] & 0xC0) !== 0x80 || (arr[i + 2] & 0xC0) !== 0x80 || (arr[i + 3] & 0xC0) !== 0x80) return false
            if (descriptor === 0xF0 && (arr[i + 1] < 0x90)) return false
            if (descriptor === 0xF4 && (arr[i + 1] >= 0x90)) return false
            i += 4
        } else {
            return false
        }
    }
    return true
}

const TRANSCODE_ENCODINGS = new Set(['ascii', 'latin1', 'binary', 'utf8', 'utf-8', 'utf16le', 'ucs2', 'ucs-2'])

export function transcode(source: Uint8Array, fromEnc: string, toEnc: string): Buffer {
    if (!(source instanceof Uint8Array)) {
        throw makeErr(TypeError, 'ERR_INVALID_ARG_TYPE', `The "source" argument must be an instance of Buffer or Uint8Array. Received ${formatReceived(source)}`)
    }
    const fromLower = typeof fromEnc === 'string' ? fromEnc.toLowerCase() : ''
    const toLower = typeof toEnc === 'string' ? toEnc.toLowerCase() : ''
    if (!TRANSCODE_ENCODINGS.has(fromLower) || !TRANSCODE_ENCODINGS.has(toLower)) {
        const err: any = makeErr(Error, 'U_ILLEGAL_ARGUMENT_ERROR', 'Unable to transcode Buffer [U_ILLEGAL_ARGUMENT_ERROR]')
        err.errno = 1
        throw err
    }
    const buf = source instanceof Buffer ? source : Buffer.from(source)
    const str = buf.toString(fromLower)
    return Buffer.from(str, toLower)
}

export function resolveObjectURL(id: string): any {
    if (arguments.length === 0 || id === undefined) {
        return undefined
    }
    const map: Map<string, any> | undefined = (globalThis as any).__qjsObjectUrls
    return map ? map.get(String(id)) : undefined
}
