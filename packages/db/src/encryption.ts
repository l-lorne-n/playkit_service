const INSECURE_DEFAULTS = [
  "default-key-change-in-production-32-chars",
  "your-32-character-encryption-key!!",
]

function getEncryptionKey(): string {
  const key = process.env.ENCRYPTION_KEY || ""
  if (!key || INSECURE_DEFAULTS.includes(key)) {
    throw new Error(
      "ENCRYPTION_KEY is missing or set to an insecure default. " +
      "Generate a secure key with: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\""
    )
  }
  return key
}

/**
 * 将字符串转换为ArrayBuffer
 */
function stringToArrayBuffer(str: string): ArrayBuffer {
  const encoder = new TextEncoder()
  return encoder.encode(str).buffer as ArrayBuffer
}

/**
 * 将ArrayBuffer转换为字符串
 */
function arrayBufferToString(buffer: ArrayBuffer): string {
  const decoder = new TextDecoder()
  return decoder.decode(buffer)
}

/**
 * 将ArrayBuffer转换为base64字符串
 */
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ""
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

/**
 * 将base64字符串转换为ArrayBuffer
 */
function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes.buffer as ArrayBuffer
}

/**
 * 使用PBKDF2派生密钥
 */
async function deriveKey(password: string, salt: ArrayBuffer): Promise<CryptoKey> {
  const passwordBuffer = stringToArrayBuffer(password)

  // 导入密码作为密钥材料
  const keyMaterial = await crypto.subtle.importKey("raw", passwordBuffer, "PBKDF2", false, ["deriveKey"])

  // 使用PBKDF2派生密钥
  return await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt,
      iterations: 100000,
      hash: "SHA-256",
    },
    keyMaterial,
    {
      name: "AES-GCM",
      length: 256,
    },
    false,
    ["encrypt", "decrypt"],
  )
}

/**
 * 加密API密钥
 */
export async function encryptApiKey(apiKey: string): Promise<string> {
  try {
    // 生成随机盐和初始化向量
    const salt = crypto.getRandomValues(new Uint8Array(16))
    const iv = crypto.getRandomValues(new Uint8Array(12)) // GCM推荐12字节IV

    // 派生密钥
    const key = await deriveKey(getEncryptionKey(), salt.buffer as ArrayBuffer)

    // 加密数据
    const apiKeyBuffer = stringToArrayBuffer(apiKey)
    const encryptedBuffer = await crypto.subtle.encrypt(
      {
        name: "AES-GCM",
        iv: iv,
      },
      key,
      apiKeyBuffer,
    )

    // 组合所有数据：salt + iv + encrypted
    const combined = new Uint8Array(salt.length + iv.length + encryptedBuffer.byteLength)
    combined.set(salt, 0)
    combined.set(iv, salt.length)
    combined.set(new Uint8Array(encryptedBuffer), salt.length + iv.length)

    return arrayBufferToBase64(combined.buffer as ArrayBuffer)
  } catch (error) {
    console.error("Failed to encrypt API key:", error)
    throw new Error("Encryption failed")
  }
}

/**
 * 解密API密钥
 */
export async function decryptApiKey(encryptedApiKey: string): Promise<string> {
  try {
    // 解析base64数据
    const combined = new Uint8Array(base64ToArrayBuffer(encryptedApiKey))

    // 提取各个部分
    const salt = combined.slice(0, 16)
    const iv = combined.slice(16, 28) // 12字节IV
    const encrypted = combined.slice(28)

    // 派生密钥
    const key = await deriveKey(getEncryptionKey(), salt.buffer as ArrayBuffer)

    // 解密数据
    const decryptedBuffer = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: iv,
      },
      key,
      encrypted,
    )

    return arrayBufferToString(decryptedBuffer)
  } catch (error) {
    console.error("Failed to decrypt API key:", error)
    throw new Error("Decryption failed")
  }
}

/**
 * 验证加密密钥是否有效
 */
export async function validateEncryption(): Promise<boolean> {
  try {
    const testString = "test-api-key-validation"
    const encrypted = await encryptApiKey(testString)
    const decrypted = await decryptApiKey(encrypted)
    return decrypted === testString
  } catch (error) {
    console.error("Encryption validation failed:", error)
    return false
  }
}

/**
 * 生成安全的加密密钥（用于初始化）
 */
export function generateEncryptionKey(): string {
  const array = new Uint8Array(32)
  crypto.getRandomValues(array)
  return Array.from(array, (byte) => byte.toString(16).padStart(2, "0")).join("")
}
