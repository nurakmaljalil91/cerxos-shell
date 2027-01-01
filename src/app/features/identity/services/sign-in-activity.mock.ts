import { UserLoginAttemptDto, UserSignInSessionDto } from '../../../shared/models/model';

const ago = (hours: number): string => new Date(Date.now() - hours * 3_600_000).toISOString();

/** Sign-in activity for the mock users that have signed in. Other users have none. */
export const MOCK_SESSIONS: Record<string, UserSignInSessionDto[]> = {
  '1': [
    {
      id: 'session-1',
      deviceType: 'desktop',
      deviceName: 'Chrome on Linux',
      ipAddress: '203.0.113.7',
      signedInAt: ago(3),
      lastSeenAt: ago(1),
      expiresAt: ago(-165),
      status: 'active',
    },
    {
      id: 'session-2',
      deviceType: 'mobile',
      deviceName: 'Cerxos app on Android',
      ipAddress: '198.51.100.24',
      signedInAt: ago(50),
      lastSeenAt: ago(6),
      expiresAt: ago(-118),
      status: 'active',
    },
    {
      id: 'session-3',
      deviceType: 'desktop',
      deviceName: 'Cerxos CLI',
      ipAddress: '203.0.113.7',
      signedInAt: ago(120),
      lastSeenAt: ago(120),
      expiresAt: ago(-48),
      revokedAt: ago(100),
      status: 'revoked',
    },
    {
      id: 'session-4',
      deviceType: 'unknown',
      deviceName: 'Unknown device',
      signedInAt: ago(900),
      expiresAt: ago(732),
      status: 'expired',
    },
  ],
};

export const MOCK_LOGIN_ATTEMPTS: Record<string, UserLoginAttemptDto[]> = {
  '1': [
    {
      id: 'attempt-1',
      attemptedAt: ago(3),
      isSuccessful: true,
      deviceType: 'desktop',
      deviceName: 'Chrome on Linux',
      ipAddress: '203.0.113.7',
    },
    {
      id: 'attempt-2',
      attemptedAt: ago(3.1),
      isSuccessful: false,
      failureReason: 'Invalid password.',
      deviceType: 'desktop',
      deviceName: 'Chrome on Linux',
      ipAddress: '203.0.113.7',
    },
    {
      id: 'attempt-3',
      attemptedAt: ago(50),
      isSuccessful: true,
      deviceType: 'mobile',
      deviceName: 'Cerxos app on Android',
      ipAddress: '198.51.100.24',
    },
    {
      id: 'attempt-4',
      attemptedAt: ago(120),
      isSuccessful: true,
      deviceType: 'desktop',
      deviceName: 'Cerxos CLI',
      ipAddress: '203.0.113.7',
    },
  ],
};
