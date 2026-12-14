import crypto from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

export const INSURANCE_BUCKET = "insurance-cards";

const globalForS3 = globalThis as unknown as {
  s3Client?: S3Client;
};

function getS3Client(): S3Client {
  if (!globalForS3.s3Client) {
    // Neon Object Storage uses AWS_* env vars and requires path-style addressing.
    globalForS3.s3Client = new S3Client({
      forcePathStyle: true,
    });
  }
  return globalForS3.s3Client;
}

export async function uploadInsuranceCard(
  buffer: Buffer,
  mime: string,
  ext: string,
): Promise<string> {
  const key = `cards/${crypto.randomUUID()}.${ext}`;
  const s3 = getS3Client();

  await s3.send(
    new PutObjectCommand({
      Bucket: INSURANCE_BUCKET,
      Key: key,
      Body: buffer,
      ContentType: mime,
      CacheControl: "private, no-store",
    }),
  );

  return key;
}

export async function downloadInsuranceCard(
  key: string,
): Promise<Uint8Array | null> {
  const s3 = getS3Client();
  try {
    const res = await s3.send(
      new GetObjectCommand({
        Bucket: INSURANCE_BUCKET,
        Key: key,
      }),
    );
    if (!res.Body) return null;
    return await res.Body.transformToByteArray();
  } catch (err: unknown) {
    const code = (err as { name?: string; $metadata?: { httpStatusCode?: number } });
    if (code?.name === "NoSuchKey" || code?.$metadata?.httpStatusCode === 404) {
      return null;
    }
    throw err;
  }
}

export async function deleteInsuranceCard(key: string): Promise<void> {
  const s3 = getS3Client();
  await s3.send(
    new DeleteObjectCommand({
      Bucket: INSURANCE_BUCKET,
      Key: key,
    }),
  );
}
