import {
  CompareFacesCommand,
  CreateFaceLivenessSessionCommand,
  GetFaceLivenessSessionResultsCommand,
  RekognitionClient,
} from '@aws-sdk/client-rekognition';
import { AssumeRoleCommand, STSClient } from '@aws-sdk/client-sts';
import type { FaceStart } from '@resonate/shared';
import { z } from 'zod';

type Verdict =
  { status: 'PENDING' } | { status: 'VERIFIED' | 'FAILED'; bucket: 'HIGH' | 'LOW' | 'SIMULATED' };

export interface FaceVerificationProvider {
  readonly name: FaceStart['provider'];
  start(attemptId: string): Promise<FaceStart>;
  complete(session: string | null, photos: () => Promise<Buffer[]>): Promise<Verdict>;
}

export class MockFaceVerificationProvider implements FaceVerificationProvider {
  readonly name = 'DEMO';
  constructor(environment: string) {
    if (environment === 'production' || process.env.NODE_ENV === 'production') {
      throw new Error('Mock face checks are disabled in production');
    }
  }
  async start(attemptId: string): Promise<FaceStart> {
    return { provider: this.name, attemptId };
  }
  async complete(): Promise<Verdict> {
    return { status: 'VERIFIED', bucket: 'SIMULATED' };
  }
}

export class AwsFaceVerificationProvider implements FaceVerificationProvider {
  readonly name = 'AWS';
  private readonly rekognition: RekognitionClient;
  private readonly sts: STSClient;

  constructor(
    private readonly region: string,
    private readonly streamRole: string,
  ) {
    this.rekognition = new RekognitionClient({ region });
    this.sts = new STSClient({ region });
  }

  async start(attemptId: string): Promise<FaceStart> {
    const assumed = await this.sts.send(
      new AssumeRoleCommand({
        RoleArn: this.streamRole,
        RoleSessionName: 'liveness-' + attemptId,
        DurationSeconds: 900,
        Policy: JSON.stringify({
          Version: '2012-10-17',
          Statement: [
            { Effect: 'Allow', Action: 'rekognition:StartFaceLivenessSession', Resource: '*' },
          ],
        }),
      }),
      { abortSignal: AbortSignal.timeout(7000) },
    );
    const credentials = assumed.Credentials;
    if (
      !credentials?.AccessKeyId ||
      !credentials.SecretAccessKey ||
      !credentials.SessionToken ||
      !credentials.Expiration
    ) {
      throw new Error('AWS streaming credentials are unavailable');
    }
    const started = await this.rekognition.send(
      new CreateFaceLivenessSessionCommand({
        ClientRequestToken: attemptId,
        Settings: {
          AuditImagesLimit: 0,
          ChallengePreferences: [{ Type: 'FaceMovementChallenge' }],
        },
      }),
      { abortSignal: AbortSignal.timeout(7000) },
    );
    if (!started.SessionId) throw new Error('AWS face session unavailable');
    return {
      provider: this.name,
      attemptId,
      sessionId: started.SessionId,
      region: this.region,
      credentials: {
        accessKeyId: credentials.AccessKeyId,
        secretAccessKey: credentials.SecretAccessKey,
        sessionToken: credentials.SessionToken,
        expiration: credentials.Expiration.toISOString(),
      },
    };
  }

  async complete(session: string | null, photos: () => Promise<Buffer[]>): Promise<Verdict> {
    if (!session) return { status: 'FAILED', bucket: 'LOW' };
    const result = await this.rekognition.send(
      new GetFaceLivenessSessionResultsCommand({
        SessionId: session,
      }),
      { abortSignal: AbortSignal.timeout(7000) },
    );
    const reference = result.ReferenceImage?.Bytes;
    try {
      if (result.Status === 'CREATED' || result.Status === 'IN_PROGRESS')
        return { status: 'PENDING' };
      if (result.Status !== 'SUCCEEDED' || !reference || (result.Confidence ?? 0) < 90) {
        return { status: 'FAILED', bucket: 'LOW' };
      }
      for (const photo of await photos()) {
        const compared = await this.rekognition.send(
          new CompareFacesCommand({
            SourceImage: { Bytes: reference },
            TargetImage: { Bytes: photo },
            SimilarityThreshold: 90,
          }),
          { abortSignal: AbortSignal.timeout(6000) },
        );
        if (compared.FaceMatches?.some((match) => (match.Similarity ?? 0) >= 90)) {
          return { status: 'VERIFIED', bucket: 'HIGH' };
        }
      }
      return { status: 'FAILED', bucket: 'LOW' };
    } finally {
      reference?.fill(0);
    }
  }
}

export function faceProvider(env: NodeJS.ProcessEnv) {
  if (env.NODE_ENV !== 'production')
    return new MockFaceVerificationProvider(env.NODE_ENV ?? 'development');
  const setup = z
    .object({
      AWS_REGION: z.string().min(1),
      AWS_FACE_STREAM_ROLE: z.string().regex(/^arn:aws(?:-[a-z]+)?:iam::\d{12}:role\/.+$/),
    })
    .parse(env);
  return new AwsFaceVerificationProvider(setup.AWS_REGION, setup.AWS_FACE_STREAM_ROLE);
}
