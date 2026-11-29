import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "crypto";
import { env } from "../config/env.js";

// MinIO (yerel) ve S3 (canlı) için aynı istemci
const s3 = new S3Client({
  endpoint: env.S3_ENDPOINT,
  region: env.S3_REGION,
  forcePathStyle: true, // MinIO için gerekli
  credentials: {
    accessKeyId: env.S3_ACCESS_KEY,
    secretAccessKey: env.S3_SECRET_KEY,
  },
});

const EXT_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export async function uploadFile(params: {
  userId: string;
  buffer: Buffer;
  mimeType: string;
}): Promise<{ key: string }> {
  const ext = EXT_BY_MIME[params.mimeType] ?? "bin";
  const key = `screenshots/${params.userId}/${randomUUID()}.${ext}`;
  await s3.send(
    new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      Body: params.buffer,
      ContentType: params.mimeType,
    })
  );
  return { key };
}

// Dosyayı herkese açık yapmak yerine kısa ömürlü link üretir
export async function getDownloadUrl(key: string, expiresInSeconds = 300): Promise<string> {
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }), {
    expiresIn: expiresInSeconds,
  });
}
