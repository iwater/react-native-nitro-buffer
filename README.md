# react-native-nitro-buffer

A high-performance, Node.js compatible `Buffer` implementation for React Native, powered by **Nitro Modules** and C++.

## 🚀 Features

*   **⚡️ Blazing Fast**: Implemented in C++ using Nitro Modules for maximum performance.
*   **✅ Node.js Compatible**: Drop-in replacement for the standard Node.js `Buffer` API.
*   **🔒 Type Safe**: Written in TypeScript with full type definitions.
*   **📦 Zero Dependencies**: Lightweight and efficient.
*   **📱 Cross Platform**: Works flawlessly on iOS and Android.

## 🏎️ Performance

`react-native-nitro-buffer` is significantly faster than other Buffer implementations for React Native.

### Device: Mac mini M4

| Operation | Nitro Buffer | Competitor (Craftz) | Improvement |
|:---|:---:|:---:|:---:|
| `fill(0)` | **0.01ms** | 7.38ms | **~715x 🚀** |
| `write(utf8)` | **4.24ms** | 135.75ms | **~32x 🚀** |
| `toString(utf8)` | **0.78ms** | 112.75ms | **~144x 🚀** |
| `toString(base64)` | 0.30ms | 0.30ms | 1.00x |
| `from(base64)` | **0.35ms** | 82.53ms | **~239x 🚀** |
| `toString(hex)` | **9.28ms** | 33.66ms | **~3.6x 🚀** |
| `from(hex)` | **7.66ms** | 78.49ms | **~10x 🚀** |
| `btoa(1MB)` | **9.62ms** | 133.63ms | **~14x 🚀** |
| `atob(1MB)` | **4.05ms** | 282.94ms | **~70x 🚀** |
| `alloc(1MB)` | 0.05ms | **0.02ms** | 0.33x |

*> Benchmarks averaged over 50 iterations on 1MB Buffer operations.*
*> Benchmark run with `react-native-nitro-buffer` v0.3.0 vs `@craftzdog/react-native-buffer` v6.1.2 (with `react-native-quick-base64` v3.0.1) on React Native 0.81.6 (New Architecture).*

> [!NOTE]
> **About `alloc` Performance**: The slight difference in allocation time (~0.3ms) is due to the overhead of initializing the ES6 Class structure (`Object.setPrototypeOf`), which provides a cleaner and safer type inheritance model compared to the functional mixin approach. This one-time initialization cost is negligible compared to the massive **3x - 700x** performance gains in actual Buffer operations.

> [!TIP]
> **`atob`/`btoa` Optimization**: In modern React Native environments (Hermes), `global.atob` and `global.btoa` are natively implemented and highly optimized. `react-native-nitro-buffer` automatically detects and uses these native implementations if available, ensuring your app runs at peak performance while maintaining Node.js utility compatibility.

## 📦 Installation

```bash
npm install react-native-nitro-buffer react-native-nitro-modules
# or
yarn add react-native-nitro-buffer react-native-nitro-modules
```

> **Requirements**:
> - `react-native-nitro-modules` `>=0.35.0 <0.38`
> - **iOS**: Deployment target `15.1`+ (respects `min_ios_version_supported`)

### iOS Setup

```bash
cd ios && pod install
```

## 📖 Usage

Import `Buffer` directly from the package. It follows the standard [Node.js Buffer API](https://nodejs.org/api/buffer.html).

```typescript
import { Buffer } from 'react-native-nitro-buffer';

// 1. Allocation
const buf = Buffer.alloc(10);
buf.fill(0);

// 2. From String
const hello = Buffer.from('Hello World');
console.log(hello.toString('hex')); // 48656c6c6f20576f726c64

// 3. String Encoding/Decoding
const base64 = hello.toString('base64');
console.log(base64); // SGVsbG8gV29ybGQ=

const decoded = Buffer.from(base64, 'base64');
console.log(decoded.toString()); // Hello World

// 4. Binary Manipulation
const buf2 = Buffer.allocUnsafe(4);
buf2.writeUInt8(0x12, 0); // (Note: typed array methods available via standard Uint8Array API)
```

## 🧩 API Support

This library achieves **100% API compatibility** with Node.js `Buffer`.

### Static Methods
*   `Buffer.alloc(size, fill, encoding)`
*   `Buffer.allocUnsafe(size)`
*   `Buffer.allocUnsafeSlow(size)` / `SlowBuffer(size)`
*   `Buffer.from(array|arrayBuffer|buffer|string|object, ...)`
*   `Buffer.of(...items)`
*   `Buffer.byteLength(string, encoding)`
*   `Buffer.isBuffer(obj)`
*   `Buffer.compare(buf1, buf2)`
*   `Buffer.concat(list, totalLength)`
*   `Buffer.copyBytesFrom(view, offset, length)`
*   `Buffer.isEncoding(encoding)`
*   `Buffer.poolSize`

### Instance Methods
*   **Binary Read/Write** (both `UInt` and lowercase `Uint` aliases supported):
    *   `readInt8`, `readUInt8` / `readUint8`, `writeInt8`, `writeUInt8` / `writeUint8`
    *   `readInt16LE/BE`, `readUInt16LE/BE` / `readUint16LE/BE`, `writeInt16LE/BE`, `writeUInt16LE/BE` / `writeUint16LE/BE`
    *   `readInt32LE/BE`, `readUInt32LE/BE` / `readUint32LE/BE`, `writeInt32LE/BE`, `writeUInt32LE/BE` / `writeUint32LE/BE`
    *   `readBigInt64LE/BE`, `readBigUInt64LE/BE` / `readBigUint64LE/BE`, `writeBigInt64LE/BE`, `writeBigUInt64LE/BE` / `writeBigUint64LE/BE`
    *   `readFloatLE/BE`, `readDoubleLE/BE`, `writeFloatLE/BE`, `writeDoubleLE/BE`
    *   `readIntLE/BE`, `readUIntLE/BE` / `readUintLE/BE`, `writeIntLE/BE`, `writeUIntLE/BE` / `writeUintLE/BE`
*   **String/Search**:
    *   `includes(value, byteOffset, encoding)`
    *   `indexOf(value, byteOffset, encoding)`
    *   `lastIndexOf(value, byteOffset, encoding)`
    *   `fill(value, offset, end, encoding)`
*   **Manipulation/Utils**:
    *   `write(string, offset, length, encoding)`
    *   `toString(encoding, start, end)`
    *   `compare(target, ...)`
    *   `equals(otherBuffer)`
    *   `copy(target, ...)`
    *   `slice(start, end)` (Returns a view, similar to Node.js `subarray`)
    *   `subarray(start, end)` (Returns a `Buffer` view)
    *   `swap16()`, `swap32()`, `swap64()`
    *   `toJSON()`
    *   `inspect()`

### Module Exports
*   `atob(data)`, `btoa(data)`
*   `isAscii(input)`, `isUtf8(input)`
*   `transcode(source, fromEnc, toEnc)`
*   `resolveObjectURL(id)`
*   `constants`, `kMaxLength`, `kStringMaxLength`, `INSPECT_MAX_BYTES`
*   `SlowBuffer(length)`
*   `Blob`, `File` (re-exported from the React Native `globalThis` Web APIs, with Node.js-compatible helpers such as `Blob.prototype.bytes` and inspect formatting)

## 🔄 Interoperability

`react-native-nitro-buffer` is designed to be fully interoperable with React Native's ecosystem.

*   **Standard Uint8Array**: Instances are standard `Uint8Array`s, so they work with any API accepting standard typed arrays.
*   **`@craftzdog/react-native-buffer`**: Fully compatible. You can convert between the two or mix them in standard operations (like `concat` or `compare`) because both adhere to standard byte structures.
    ```typescript
    import { Buffer as NitroBuffer } from 'react-native-nitro-buffer';
    import { Buffer as CraftzBuffer } from '@craftzdog/react-native-buffer';

    const nBuf = NitroBuffer.from('Hello');
    const cBuf = CraftzBuffer.from(nBuf); // Works!
    ```

## ⚠️ Compatibility Notes

### Node.js v22 Error Codes & Validation
`react-native-nitro-buffer` aligns argument validation and error codes with **Node.js v22**, throwing standard `ERR_INVALID_ARG_TYPE`, `ERR_OUT_OF_RANGE`, `ERR_BUFFER_OUT_OF_BOUNDS`, `ERR_INVALID_ARG_VALUE`, and `ERR_UNKNOWN_ENCODING` errors across `read*`/`write*`, `alloc*`, `from`, `concat`, `compare`, `copy`, `fill`, `toString`, `write`, `indexOf`/`lastIndexOf`, `swap16`/`32`/`64`, and `SlowBuffer`. It also safely guards static property reconfiguration on **Hermes**.

### `toString('ascii')` Behavior

Node.js treats `'ascii'` as a legacy encoding: when encoding a string to bytes it behaves like `'latin1'`, and when decoding a `Buffer` it masks off the highest bit of each byte (`byte & 0x7F`) before converting it to a character. `react-native-nitro-buffer` follows this behavior exactly instead of substituting `U+FFFD` for bytes above `0x7F`.

```javascript
const buf = Buffer.from([0x48, 0x69, 0x80, 0xFF, 0x21]); // "Hi" + high-bit bytes + "!"
buf.toString('ascii');
// Node.js and Nitro: "Hi\u0000\u007f!" (length: 5)
```

Note that `toString('utf8')` still replaces malformed UTF-8 byte sequences with the Unicode replacement character (`U+FFFD`), matching Node.js.

## 📄 License

ISC
