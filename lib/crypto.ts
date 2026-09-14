import crypto from "crypto";

// Fallback encryption secret for local development (32 bytes)
const DEFAULT_SECRET = "uncc-academic-copilot-dev-secret-key-32b!";
const configuredSecret = process.env.ENCRYPTION_SECRET;
const ENCRYPTION_SECRET = configuredSecret || DEFAULT_SECRET;

// Derive a 32-byte key using SHA-256 from the configured secret
function getEncryptionKey(): Buffer {
  if (process.env.NODE_ENV === "production" && (!configuredSecret || configuredSecret.length < 32 || /local-demo-|local-development-|uncc-academic-copilot-dev-secret/i.test(configuredSecret))) {
    throw new Error("ENCRYPTION_SECRET must be configured with at least 32 random characters in production");
  }
  return crypto.createHash("sha256").update(ENCRYPTION_SECRET).digest();
}

/**
 * Encrypts a plain-text token using AES-256-GCM.
 * Format returned: iv:authTag:encryptedData (all hex encoded)
 */
export function encryptToken(plainText: string): string {
  if (!plainText) return "";
  const iv = crypto.randomBytes(12); // 96-bit IV recommended for GCM
  const key = getEncryptionKey();
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  let encrypted = cipher.update(plainText, "utf8", "hex");
  encrypted += cipher.final("hex");

  const authTag = cipher.getAuthTag().toString("hex");

  return `${iv.toString("hex")}:${authTag}:${encrypted}`;
}

/**
 * Decrypts an encrypted token string (iv:authTag:encryptedData).
 * Returns empty string if invalid or fails decryption.
 */
export function decryptToken(encryptedString: string): string {
  if (!encryptedString) return "";
  
  // If the string is not in iv:authTag:encrypted format (e.g. legacy plain tokens during migration), return as-is
  const parts = encryptedString.split(":");
  if (parts.length !== 3) {
    return process.env.NODE_ENV === "production" ? "" : encryptedString;
  }

  try {
    const [ivHex, authTagHex, encryptedHex] = parts;
    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(authTagHex, "hex");
    const key = getEncryptionKey();

    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encryptedHex, "hex", "utf8");
    decrypted += decipher.final("utf8");

    return decrypted;
  } catch (err) {
    console.error("Failed to decrypt stored Canvas token");
    return "";
  }
}

/**
 * Masks a token for display in the frontend (e.g., ••••••••abcd)
 */
export function maskToken(token: string): string {
  if (!token) return "";
  const decrypted = decryptToken(token);
  if (decrypted.length <= 4) return "••••";
  const lastFour = decrypted.slice(-4);
  return `••••••••••••${lastFour}`;
}

/**
 * Computes a SHA-256 hash of a file buffer or string for deduplication
 */
export function hashFile(content: Buffer | string): string {
  return crypto.createHash("sha256").update(content).digest("hex");
}
