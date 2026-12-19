# react-native-nitro-buffer

基于 **Nitro Modules** 和 C++ 构建的高性能、Node.js 兼容的 React Native `Buffer` 实现。

## 🚀 特性

*   **⚡️ 极速**: 使用 Nitro Modules 和 C++ 实现，性能极致。
*   **✅ Node.js 兼容**: 可直接替换标准的 Node.js `Buffer` API。
*   **🔒 类型安全**: 全 TypeScript 编写，提供完整的类型定义。
*   **📦 零依赖**: 轻量且高效。
*   **📱 跨平台**: 完美支持 iOS 和 Android。

## 🏎️ 性能

`react-native-nitro-buffer` 比 React Native 的其他 Buffer 实现要快得多。

### 设备: Mac mini M4

| 操作 | Nitro Buffer | 竞品 (Craftz) | 提升幅度 |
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

*> 基准测试基于 1MB Buffer 操作，取 50 次迭代平均值。*
*> 基准测试使用版本：`react-native-nitro-buffer` v0.3.0 vs `@craftzdog/react-native-buffer` v6.1.2 (底层依赖 `react-native-quick-base64` v3.0.1)，运行于 React Native 0.81.6 (New Architecture)。*

> [!NOTE]
> **关于 `alloc` 性能**: `alloc` 时间上的微小差异 (~0.3ms) 是由于初始化 ES6 Class 结构 (`Object.setPrototypeOf`) 带来的开销，这相比于函数式混入 (functional mixin) 提供了更清晰和安全的类型继承模型。与实际 Buffer 操作中获得的约 **3x - 700x** 巨大性能提升相比，这一一次性的初始化成本可以忽略不计。

> [!TIP]
> **`atob`/`btoa` 优化**: 在现代 React Native 环境（Hermes）中，`global.atob` 和 `global.btoa` 是原生实现且经过高度优化的。`react-native-nitro-buffer` 会自动检测并优先使用这些原生实现，确保应用在保持 Node.js 工具函数兼容性的同时，拥有极致的性能。

## 📦 安装

```bash
npm install react-native-nitro-buffer react-native-nitro-modules
# 或
yarn add react-native-nitro-buffer react-native-nitro-modules
```

> **环境要求**：
> - `react-native-nitro-modules` `>=0.35.0 <0.38`
> - **iOS**：最低部署版本 `15.1`+（自动跟随 `min_ios_version_supported`）

### iOS 设置

```bash
cd ios && pod install
```

## 📖 使用

直接从包中导入 `Buffer`。它遵循标准的 [Node.js Buffer API](https://nodejs.org/api/buffer.html)。

```typescript
import { Buffer } from 'react-native-nitro-buffer';

// 1. 分配内存
const buf = Buffer.alloc(10);
buf.fill(0);

// 2. 从字符串创建
const hello = Buffer.from('Hello World');
console.log(hello.toString('hex')); // 48656c6c6f20576f726c64

// 3. 字符串编码/解码
const base64 = hello.toString('base64');
console.log(base64); // SGVsbG8gV29ybGQ=

const decoded = Buffer.from(base64, 'base64');
console.log(decoded.toString()); // Hello World

// 4. 二进制操作
const buf2 = Buffer.allocUnsafe(4);
buf2.writeUInt8(0x12, 0); // (注意：可通过标准 Uint8Array API 使用类型化数组方法)
```

## 🧩 API 支持

本库实现了 Node.js `Buffer` 的 **100% API 兼容性**。

### 静态方法 (Static Methods)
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

### 实例方法 (Instance Methods)
*   **二进制读写 (Binary Read/Write)**（同时支持 `UInt` 与小写 `Uint` 别名）：
    *   `readInt8`, `readUInt8` / `readUint8`, `writeInt8`, `writeUInt8` / `writeUint8`
    *   `readInt16LE/BE`, `readUInt16LE/BE` / `readUint16LE/BE`, `writeInt16LE/BE`, `writeUInt16LE/BE` / `writeUint16LE/BE`
    *   `readInt32LE/BE`, `readUInt32LE/BE` / `readUint32LE/BE`, `writeInt32LE/BE`, `writeUInt32LE/BE` / `writeUint32LE/BE`
    *   `readBigInt64LE/BE`, `readBigUInt64LE/BE` / `readBigUint64LE/BE`, `writeBigInt64LE/BE`, `writeBigUInt64LE/BE` / `writeBigUint64LE/BE`
    *   `readFloatLE/BE`, `readDoubleLE/BE`, `writeFloatLE/BE`, `writeDoubleLE/BE`
    *   `readIntLE/BE`, `readUIntLE/BE` / `readUintLE/BE`, `writeIntLE/BE`, `writeUIntLE/BE` / `writeUintLE/BE`
*   **字符串/搜索 (String/Search)**:
    *   `includes(value, byteOffset, encoding)`
    *   `indexOf(value, byteOffset, encoding)`
    *   `lastIndexOf(value, byteOffset, encoding)`
    *   `fill(value, offset, end, encoding)`
*   **操作/工具 (Manipulation/Utils)**:
    *   `write(string, offset, length, encoding)`
    *   `toString(encoding, start, end)`
    *   `compare(target, ...)`
    *   `equals(otherBuffer)`
    *   `copy(target, ...)`
    *   `slice(start, end)` (返回视图，类似于 Node.js `subarray`)
    *   `subarray(start, end)` (返回 `Buffer` 视图)
    *   `swap16()`, `swap32()`, `swap64()`
    *   `toJSON()`
    *   `inspect()`

### 模块导出 (Module Exports)
*   `atob(data)`, `btoa(data)`
*   `isAscii(input)`, `isUtf8(input)`
*   `transcode(source, fromEnc, toEnc)`
*   `resolveObjectURL(id)`
*   `constants`, `kMaxLength`, `kStringMaxLength`, `INSPECT_MAX_BYTES`
*   `SlowBuffer(length)`
*   `Blob`, `File`（从 React Native `globalThis` Web API 重新导出，并补充 `Blob.prototype.bytes`、inspect 格式化等 Node.js 兼容辅助行为）

## 🔄 互操作性 (Interoperability)

`react-native-nitro-buffer` 旨在与 React Native 生态系统完全互操作。

*   **标准 Uint8Array**: 实例是标准的 `Uint8Array`，因此它们适用于任何接受标准类型化数组的 API。
*   **`@craftzdog/react-native-buffer`**: 完全兼容。你可以在两者之间进行转换，或者在标准操作（如 `concat` 或 `compare`）中混合使用它们，因为两者都遵循标准的字节结构。
    ```typescript
    import { Buffer as NitroBuffer } from 'react-native-nitro-buffer';
    import { Buffer as CraftzBuffer } from '@craftzdog/react-native-buffer';

    const nBuf = NitroBuffer.from('Hello');
    const cBuf = CraftzBuffer.from(nBuf); // 正常工作!
    ```

## ⚠️ 兼容性说明

### Node.js v22 错误码与参数校验
`react-native-nitro-buffer` 已对齐 **Node.js v22** 的参数校验与错误码规范，在 `read*`/`write*`、`alloc*`、`from`、`concat`、`compare`、`copy`、`fill`、`toString`、`write`、`indexOf`/`lastIndexOf`、`swap16`/`32`/`64` 及 `SlowBuffer` 等方法中抛出标准的 `ERR_INVALID_ARG_TYPE`、`ERR_OUT_OF_RANGE`、`ERR_BUFFER_OUT_OF_BOUNDS`、`ERR_INVALID_ARG_VALUE` 与 `ERR_UNKNOWN_ENCODING` 错误；同时在 **Hermes** 环境下安全保护静态属性重配置。

### `toString('ascii')` 行为

Node.js 将 `'ascii'` 视为历史遗留编码：编码字符串时行为与 `'latin1'` 相同；解码 `Buffer` 时会先屏蔽每个字节的最高位（`byte & 0x7F`），再转换为字符。`react-native-nitro-buffer` 严格遵循这一行为，而不会将大于 `0x7F` 的字节替换为 `U+FFFD`。

```javascript
const buf = Buffer.from([0x48, 0x69, 0x80, 0xFF, 0x21]); // "Hi" + 高位字节 + "!"
buf.toString('ascii');
// Node.js 与 Nitro: "Hi\u0000\u007f!" (length: 5)
```

注意：`toString('utf8')` 仍会按照 Node.js 的行为，将非法的 UTF-8 字节序列替换为 Unicode 替换字符 (`U+FFFD`)。

## 📄 许可

ISC
