import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { DetectModerationLabelsCommand, RekognitionClient } from '@aws-sdk/client-rekognition';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { maxPhotoBytes, photoMimeSchema } from '@resonate/shared';
import sharp from 'sharp';

export interface PhotoStorage {
  presignPut(key: string, mime: string, size: number): Promise<string | null>;
  presignGet(key: string): Promise<string | null>;
  put(key: string, data: Buffer, mime: string, once?: boolean): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}

export class LocalPhotoStorage implements PhotoStorage {
  constructor(private readonly root = resolve(__dirname, '../../../.local/photos')) {}
  async presignPut() {
    return null;
  }
  async presignGet() {
    return null;
  }
  async put(key: string, data: Buffer, _mime: string, once = false) {
    await mkdir(this.root, { recursive: true });
    await writeFile(resolve(this.root, key), data, { mode: 0o600, flag: once ? 'wx' : 'w' });
  }
  async get(key: string) {
    return readFile(resolve(this.root, key));
  }
  async remove(key: string) {
    await rm(resolve(this.root, key), { force: true });
  }
}

export class S3PhotoStorage implements PhotoStorage {
  constructor(
    private readonly client: S3Client,
    private readonly bucket: string,
  ) {}
  async presignPut(key: string, mime: string, size: number) {
    return getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: mime,
        ContentLength: size,
      }),
      {
        expiresIn: 300,
        signableHeaders: new Set(['content-type', 'content-length']),
      },
    );
  }
  async presignGet(key: string) {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ResponseCacheControl: 'private, no-store',
      }),
      { expiresIn: 60 },
    );
  }
  async put(key: string, data: Buffer, mime: string) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: data,
        ContentType: mime,
      }),
    );
  }
  async get(key: string) {
    const response = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    if (!response.Body || !response.ContentLength || response.ContentLength > maxPhotoBytes) {
      if (response.Body && 'destroy' in response.Body) response.Body.destroy();
      throw new Error('Unexpected image size');
    }
    return Buffer.from(await response.Body.transformToByteArray());
  }
  async remove(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}

export interface ModerationProvider {
  allow(image: Buffer): Promise<boolean>;
}

export class MockModerationProvider implements ModerationProvider {
  async allow() {
    return true;
  }
}

export class RekognitionModerationProvider implements ModerationProvider {
  constructor(private readonly client: RekognitionClient) {}
  async allow(image: Buffer) {
    const response = await this.client.send(
      new DetectModerationLabelsCommand({
        Image: { Bytes: image },
        MinConfidence: 70,
      }),
      { abortSignal: AbortSignal.timeout(9000) },
    );
    return !response.ModerationLabels?.length;
  }
}

export const stagedPhoto = (id: string) => id + '.incoming';
export const photoVariant = (id: string, tiny = false) => id + (tiny ? '.small.jpg' : '.jpg');

export async function renderPhoto(bytes: Buffer, mime: string) {
  if (bytes.length > maxPhotoBytes || !photoMimeSchema.safeParse(mime).success)
    throw new Error('Invalid photo');
  const format = mime.split('/')[1];
  const image = sharp(bytes, { limitInputPixels: 25_000_000, failOn: 'warning' });
  const meta = await image.metadata();
  if (
    meta.format !== format ||
    !meta.width ||
    !meta.height ||
    meta.width < 200 ||
    meta.height < 200 ||
    (meta.pages ?? 1) > 1
  )
    throw new Error('Unsupported photo');
  const normalized = image.autoOrient().flatten({ background: '#17121e' });
  const [large, small] = await Promise.all(
    [900, 320].map((width) =>
      normalized
        .clone()
        .resize({ width, height: width, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 83, mozjpeg: true })
        .toBuffer(),
    ),
  );
  if (!large || !small) throw new Error('Image encoding failed');
  return { large, small };
}

export function photoProviders(env: NodeJS.ProcessEnv) {
  const production = env.NODE_ENV === 'production';
  const credentials =
    env.S3_ACCESS_KEY && env.S3_SECRET_KEY
      ? { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY }
      : undefined;
  if (production && (!env.S3_BUCKET || !env.AWS_REGION)) {
    throw new Error('Production requires private object storage and image moderation');
  }
  const s3 = env.S3_BUCKET
    ? new S3PhotoStorage(
        new S3Client({
          region: env.S3_REGION ?? env.AWS_REGION ?? 'us-east-1',
          endpoint: env.S3_ENDPOINT,
          forcePathStyle: Boolean(env.S3_ENDPOINT),
          credentials,
          requestChecksumCalculation: 'WHEN_REQUIRED',
        }),
        env.S3_BUCKET,
      )
    : new LocalPhotoStorage();
  const moderation = production
    ? new RekognitionModerationProvider(new RekognitionClient({ region: env.AWS_REGION }))
    : new MockModerationProvider();
  return { storage: s3, moderation };
}
