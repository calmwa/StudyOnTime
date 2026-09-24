import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { mkdir, writeFile, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

function storage() {
  const remote = process.env.STORAGE_PROVIDER === "s3";
  if (!remote && process.env.NODE_ENV === "production") throw new Error("Production document storage requires STORAGE_PROVIDER=s3");
  if (!remote) return null;
  const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
  if (!S3_ENDPOINT || !S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) throw new Error("Object storage is not configured");
  return { bucket: S3_BUCKET, client: new S3Client({ endpoint: S3_ENDPOINT, region: process.env.S3_REGION || "auto", maxAttempts: 2, requestHandler: { connectionTimeout: 5_000, requestTimeout: 15_000 }, credentials: { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY } }) };
}
function keyFor(userId: string, documentId: string) {
  return `documents/${createHash("sha256").update(userId).digest("hex")}/${createHash("sha256").update(documentId).digest("hex")}`;
}
function checkedKey(userId: string, storedPath: string) {
  const key = storedPath.replace(/^(s3|local):/, "");
  const prefix = `documents/${createHash("sha256").update(userId).digest("hex")}/`;
  if (!key.startsWith(prefix) || !/^[a-f0-9]{64}$/.test(key.slice(prefix.length))) throw new Error("Invalid document storage path");
  return key;
}
export async function storeDocument(userId: string, documentId: string, bytes: Buffer, contentType: string) {
  const key = keyFor(userId, documentId), remote = storage();
  if (remote) {
    await remote.client.send(new PutObjectCommand({ Bucket: remote.bucket, Key: key, Body: bytes, ContentType: contentType }));
    return `s3:${key}`;
  }
  const file = path.join(process.cwd(), "uploads", key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, bytes, { mode: 0o600 });
  return `local:${key}`;
}
export async function downloadDocument(userId: string, storedPath: string, fileName: string) {
  const key = checkedKey(userId, storedPath);
  const disposition = `attachment; filename="${fileName.replace(/[^A-Za-z0-9._-]/g, "_")}"`;
  if (storedPath.startsWith("s3:")) {
    const remote = storage();
    if (!remote) throw new Error("Object storage is not configured");
    const url = await getSignedUrl(remote.client, new GetObjectCommand({ Bucket: remote.bucket, Key: key, ResponseContentDisposition: disposition }), { expiresIn: 60 });
    return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store" } });
  }
  return new Response(new Uint8Array(await readFile(path.join(process.cwd(), "uploads", key))), { headers: { "Content-Type": "application/octet-stream", "Content-Disposition": disposition, "Cache-Control": "no-store" } });
}
export async function deleteStoredDocument(userId: string, storedPath: string) {
  const key = checkedKey(userId, storedPath);
  if (storedPath.startsWith("s3:")) {
    const remote = storage();
    if (!remote) throw new Error("Object storage is not configured");
    await remote.client.send(new DeleteObjectCommand({ Bucket: remote.bucket, Key: key }));
  } else await rm(path.join(process.cwd(), "uploads", key), { force: true });
}

/** Private bytes for the Study Buddy viewer; never expose storage credentials to the client. */
export async function readStoredDocument(userId: string, storedPath: string): Promise<Uint8Array> {
  const key = checkedKey(userId, storedPath);
  if (storedPath.startsWith("s3:")) {
    const remote = storage();
    if (!remote) throw new Error("Object storage is not configured");
    const response = await remote.client.send(new GetObjectCommand({ Bucket: remote.bucket, Key: key }));
    if (!response.Body || (response.ContentLength ?? Infinity) > 4 * 1024 * 1024) throw new Error("Preview exceeds the current size limit");
    return response.Body.transformToByteArray();
  }
  const bytes = await readFile(path.join(process.cwd(), "uploads", key));
  if (bytes.length > 4 * 1024 * 1024) throw new Error("Preview exceeds the current size limit");
  return new Uint8Array(bytes);
}
