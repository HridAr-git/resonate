import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

export interface KeyProvider {
  current(): { id: string; key: Buffer };
  resolve(id: string): Buffer;
}

class EnvKeys implements KeyProvider {
  constructor(
    private readonly id: string,
    private readonly keys: Record<string, string>,
  ) {}

  current() {
    return { id: this.id, key: this.resolve(this.id) };
  }

  resolve(id: string) {
    const value = Object.hasOwn(this.keys, id) ? this.keys[id] : undefined;
    if (!value) throw new Error('Encryption key unavailable');
    const key = Buffer.from(value, 'base64url');
    if (key.length !== 32) throw new Error('Invalid encryption key');
    return key;
  }
}

function seal(key: Buffer, value: Buffer, aad: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(aad));
  const bytes = Buffer.concat([cipher.update(value), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), bytes]).toString('base64url');
}

function open(key: Buffer, encoded: string, aad: string) {
  const bytes = Buffer.from(encoded, 'base64url');
  const cipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
  cipher.setAuthTag(bytes.subarray(12, 28));
  cipher.setAAD(Buffer.from(aad));
  return Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]);
}

export class Vault {
  private readonly keys: KeyProvider;
  private readonly auth: Buffer;

  constructor(current: string, keys: Record<string, string>, hmacKey: string) {
    this.keys = new EnvKeys(current, keys);
    this.auth = Buffer.from(hmacKey, 'base64url');
    if (this.auth.length !== 32) throw new Error('Invalid authentication key');
    this.keys.current();
  }

  digest(scope: string, value: string) {
    return createHmac('sha256', this.auth).update(scope).update('\0').update(value).digest('hex');
  }

  encrypt(value: string, purpose: string) {
    const { id, key } = this.keys.current();
    const dataKey = randomBytes(32);
    return [
      'v1',
      id,
      seal(key, dataKey, 'key:' + purpose),
      seal(dataKey, Buffer.from(value), 'data:' + purpose),
    ].join('.');
  }

  decrypt(value: string, purpose: string) {
    const [version, id, wrapped, data] = value.split('.');
    if (version !== 'v1' || !id || !wrapped || !data) throw new Error('Invalid ciphertext');
    const dataKey = open(this.keys.resolve(id), wrapped, 'key:' + purpose);
    return open(dataKey, data, 'data:' + purpose).toString('utf8');
  }
}

export const token = () => randomBytes(32).toString('base64url');
export const tokenHash = (value: string) => createHash('sha256').update(value).digest('hex');
export const equalDigest = (left: string, right: string) =>
  timingSafeEqual(Buffer.from(left, 'hex'), Buffer.from(right, 'hex'));
