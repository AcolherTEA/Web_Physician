export type AccountType = "CAREGIVER" | "PHYSICIAN";

export type UserSummary = {
  id: string;
  fullName: string;
  email: string;
  accountType: AccountType;
};

export type AuthTokensResponse = {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  sessionId: string;
  accountType: AccountType;
  user: UserSummary;
};

export type MessageResponse = {
  message: string;
};

export type ApiErrorBody = {
  code?: string;
  message?: string;
  detail?: string;
  error?: string;
  details?: string[];
};

export type PatientProfileStatus = "PENDING_CAREGIVER" | "COMPLETE";

export type PatientSummary = {
  id: string;
  code: string;
  fullName: string;
  birthDate: string;
  profileStatus: PatientProfileStatus;
  municipality?: string | null;
  sex?: string | null;
};

export type CaregiverSummary = {
  userId: string;
  code: string | null;
  fullName: string;
  email: string;
  cpfMasked: string | null;
  patientCount: number;
};

export type CaregiverDetail = CaregiverSummary & {
  patients: Array<{
    id: string;
    code: string;
    fullName: string;
    profileStatus: PatientProfileStatus;
  }>;
};

export type CaregiverInviteStatus = "PENDING" | "ACCEPTED" | "EXPIRED" | "REVOKED";

export type CaregiverInvite = {
  id: string;
  patientId: string;
  email: string;
  status: CaregiverInviteStatus;
  expiresAt: string;
  createdAt: string;
  inviteToken?: string | null;
};
