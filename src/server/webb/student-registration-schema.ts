import { z } from "zod";

export const studentRegistrationSchema = z.object({
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/),
  password: z.string().min(8).max(128),
  citizenId: z.string().regex(/^\d{13}$/),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  email: z.email().trim().max(254),
  phone: z.string().trim().regex(/^\d{10}$/),
  province: z.string().trim().min(1).max(100),
  school: z.string().trim().min(1).max(200),
  education: z.string().trim().min(1).max(100),
});
