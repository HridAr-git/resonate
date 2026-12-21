export interface SmsProvider {
  send(phone: string, code: string, reference: string): Promise<void>;
}

export class ConsoleSmsProvider implements SmsProvider {
  constructor(private readonly environment: string) {}

  async send(_phone: string, code: string, reference: string) {
    if (this.environment !== 'development' || process.env.NODE_ENV === 'production') {
      throw new Error('Console SMS is development-only');
    }
    console.info(`[demo SMS ${reference}] ${code}`);
  }
}

export class TwilioVerifyProvider implements SmsProvider {
  constructor(
    private readonly account: string,
    private readonly authToken: string,
    private readonly service: string,
  ) {}

  async send(phone: string, code: string) {
    const result = await fetch(
      `https://verify.twilio.com/v2/Services/${this.service}/Verifications`,
      {
        method: 'POST',
        headers: {
          Authorization:
            'Basic ' + Buffer.from(`${this.account}:${this.authToken}`).toString('base64'),
        },
        body: new URLSearchParams({ To: phone, Channel: 'sms', CustomCode: code }),
        signal: AbortSignal.timeout(7000),
      },
    );
    if (!result.ok) throw new Error('SMS provider rejected delivery');
    await result.body?.cancel();
  }
}
