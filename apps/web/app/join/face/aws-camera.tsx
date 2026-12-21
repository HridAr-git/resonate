'use client';

import '@aws-amplify/ui-react/styles.css';
import { FaceLivenessDetectorCore } from '@aws-amplify/ui-react-liveness';
import type { FaceStart } from '@resonate/shared';

export default function AwsCamera({
  session,
  complete,
  failure,
}: {
  session: Extract<FaceStart, { provider: 'AWS' }>;
  complete: () => Promise<void>;
  failure: () => void;
}) {
  return (
    <FaceLivenessDetectorCore
      sessionId={session.sessionId}
      region={session.region}
      config={{
        credentialProvider: async () => ({
          ...session.credentials,
          expiration: new Date(session.credentials.expiration),
        }),
      }}
      onAnalysisComplete={complete}
      onError={failure}
      onUserCancel={failure}
    />
  );
}
