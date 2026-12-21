import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { Vault } from './security';

const key = () => randomBytes(32).toString('base64url');

describe('private fields', () => {
  it('uses independent ciphertexts and reads fields written before key rotation', () => {
    const previous = key();
    const current = key();
    const hmac = key();
    const oldVault = new Vault('old', { old: previous }, hmac);
    const newVault = new Vault('new', { old: previous, new: current }, hmac);
    const record = oldVault.encrypt('private', 'test:a');
    expect(record).not.toBe(oldVault.encrypt('private', 'test:a'));
    expect(newVault.decrypt(record, 'test:a')).toBe('private');
    expect(() => newVault.decrypt(record, 'test:b')).toThrow();
    expect(newVault.digest('index', 'example')).toBe(oldVault.digest('index', 'example'));
    expect(newVault.digest('index', 'example')).not.toBe(newVault.digest('different', 'example'));
  });
});
