import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  floorToTwoHourWindow,
  type CompletedPart,
  type HeadObjectResult,
  type SignedReadKind,
  type SignedUrlResult,
  type StorageProvider,
} from "./types";

/**
 * S3-compatible StorageProvider for Backblaze B2 (default $0 prod, no card)
 * and Cloudflare R2 (drop-in switch via S3_ENDPOINT/S3_REGION/S3_BUCKET).
 */
export class S3StorageProvider implements StorageProvider {
  readonly providerName = "s3" as const;
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(config?: {
    endpoint?: string;
    region?: string;
    bucket?: string;
    accessKeyId?: string;
    secretAccessKey?: string;
  }) {
    const endpoint = config?.endpoint ?? process.env.S3_ENDPOINT;
    const region = config?.region ?? process.env.S3_REGION ?? "auto";
    const bucket = config?.bucket ?? process.env.S3_BUCKET;
    const accessKeyId = config?.accessKeyId ?? process.env.S3_ACCESS_KEY_ID;
    const secretAccessKey =
      config?.secretAccessKey ?? process.env.S3_SECRET_ACCESS_KEY;

    if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
      throw new Error(
        "Missing S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, or S3_SECRET_ACCESS_KEY"
      );
    }

    this.bucket = bucket;
    this.client = new S3Client({
      endpoint,
      region,
      credentials: { accessKeyId, secretAccessKey },
      forcePathStyle: true,
    });
  }

  async initMultipartUpload(params: {
    key: string;
    contentType: string;
    cacheControl?: string;
  }): Promise<{ uploadId: string }> {
    const res = await this.client.send(
      new CreateMultipartUploadCommand({
        Bucket: this.bucket,
        Key: params.key,
        ContentType: params.contentType,
        CacheControl: params.cacheControl,
      })
    );
    if (!res.UploadId) {
      throw new Error("S3 CreateMultipartUpload did not return UploadId");
    }
    return { uploadId: res.UploadId };
  }

  async getUploadPartUrl(params: {
    key: string;
    uploadId: string;
    partNumber: number;
    expiresInSeconds?: number;
  }): Promise<SignedUrlResult> {
    const ttl = params.expiresInSeconds ?? 900;
    const url = await getSignedUrl(
      this.client,
      new UploadPartCommand({
        Bucket: this.bucket,
        Key: params.key,
        UploadId: params.uploadId,
        PartNumber: params.partNumber,
      }),
      { expiresIn: ttl }
    );
    return {
      url,
      expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
    };
  }

  async completeMultipartUpload(params: {
    key: string;
    uploadId: string;
    parts: CompletedPart[];
  }): Promise<void> {
    await this.client.send(
      new CompleteMultipartUploadCommand({
        Bucket: this.bucket,
        Key: params.key,
        UploadId: params.uploadId,
        MultipartUpload: {
          Parts: [...params.parts]
            .sort((a, b) => a.partNumber - b.partNumber)
            .map((p) => ({ PartNumber: p.partNumber, ETag: p.etag })),
        },
      })
    );
  }

  async abortMultipartUpload(params: {
    key: string;
    uploadId: string;
  }): Promise<void> {
    await this.client.send(
      new AbortMultipartUploadCommand({
        Bucket: this.bucket,
        Key: params.key,
        UploadId: params.uploadId,
      })
    );
  }

  async getSignedReadUrl(params: {
    key: string;
    kind: SignedReadKind;
    expiresInSeconds?: number;
    downloadFilename?: string;
  }): Promise<SignedUrlResult> {
    const isCacheableThumb =
      params.kind === "poster" || params.kind === "sprite";
    const signingDate = isCacheableThumb ? floorToTwoHourWindow() : new Date();
    const ttl = params.expiresInSeconds ?? (isCacheableThumb ? 14_400 : 3_600);

    const url = await getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: params.key,
        ResponseContentDisposition:
          params.kind === "download" && params.downloadFilename
            ? `attachment; filename="${params.downloadFilename.replace(/"/g, "")}"`
            : undefined,
      }),
      {
        expiresIn: ttl,
        signingDate,
      }
    );

    return {
      url,
      expiresAt: new Date(signingDate.getTime() + ttl * 1000).toISOString(),
    };
  }

  async headObject(key: string): Promise<HeadObjectResult> {
    try {
      const res = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key })
      );
      return {
        exists: true,
        sizeBytes: res.ContentLength ?? 0,
        contentType: res.ContentType,
      };
    } catch {
      return { exists: false, sizeBytes: 0 };
    }
  }

  async putObject(params: {
    key: string;
    body: Uint8Array;
    contentType: string;
    cacheControl?: string;
  }): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: params.key,
        Body: params.body,
        ContentType: params.contentType,
        CacheControl: params.cacheControl,
      })
    );
  }

  async deleteObjects(keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    await this.client.send(
      new DeleteObjectsCommand({
        Bucket: this.bucket,
        Delete: {
          Objects: keys.map((Key) => ({ Key })),
          Quiet: true,
        },
      })
    );
  }
}
