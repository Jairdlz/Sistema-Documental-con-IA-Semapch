import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "crypto";
import { s3Client } from "../config/s3";
import { env } from "../config/env";

export async function createUploadUrl(mimeType: string) {
  const key = `expedientes/${randomUUID()}`;
  const command = new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, ContentType: mimeType });
  return { key, uploadUrl: await getSignedUrl(s3Client, command, { expiresIn: 900 }) };
}

export async function createViewUrl(key: string) {
  return getSignedUrl(s3Client, new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }), { expiresIn: 900 });
}
