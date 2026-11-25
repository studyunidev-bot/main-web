import { DefaultSession, DefaultUser } from "next-auth";
import { DefaultJWT } from "next-auth/jwt";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: string;
      role_id: number | string;
      siteKey: string;
      authIssuedAt?: number | null;
    } & DefaultSession["user"];
    accessToken?: string;
    error?: string;
  }

  interface User extends DefaultUser {
    role: string;
    role_id: number | string;
    siteKey: string;
    authIssuedAt?: number | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT extends DefaultJWT {
    role: string;
    role_id: number | string;
    id: string;
    siteKey: string;
    authIssuedAt?: number;
    accessToken?: string;
    accessTokenExpires?: number;
    error?: string;
  }
}
