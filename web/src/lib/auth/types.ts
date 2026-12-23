export type UserRole = "student" | "teacher" | "admin" | "system";

export type UserStatus = "active" | "deactivated";

export interface AuthUser {
  id: string;
  email: string;
  display_name: string;
  role: UserRole;
  status: UserStatus;
  group_id: string | null;
  created_at: string;
}

export interface AuthSession {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  user: AuthUser;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail?: string;
  code?: string;
}
