import { z } from 'zod';
import type { PortalRole } from './portalTypes';

export const portalLoginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
  captchaToken: z.string().min(1, 'Security verification code is required.'),
  captchaAnswer: z.string().trim().min(1, 'Enter the security verification code.'),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current or temporary password.'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters long.')
      .max(128, 'Password cannot exceed 128 characters.'),
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New passwords do not match.',
    path: ['confirmPassword'],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: 'Choose a new password that differs from your temporary password.',
    path: ['newPassword'],
  });

export const provisionUserSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required (min 2 characters).').max(120),
    email: z.string().trim().email('Valid email address is required.').max(160),
    phone: z
      .string()
      .trim()
      .regex(/^[0-9+\-\s()]{7,18}$/, 'Enter a valid phone number.')
      .optional()
      .or(z.literal('')),
    role: z.enum(['student', 'faculty', 'admin']),
    temporaryPassword: z
      .string()
      .min(8, 'Temporary password must be at least 8 characters.')
      .max(128),
    mustChangePassword: z.boolean().default(true),
    // Student-specific
    admissionNumber: z.string().trim().max(40).optional().or(z.literal('')),
    program: z.enum(['JEE', 'NEET', 'FOUNDATION']).default('JEE'),
    currentClass: z.string().trim().max(40).optional().or(z.literal('')),
    guardianName: z.string().trim().max(120).optional().or(z.literal('')),
    // Faculty-specific
    facultyCode: z.string().trim().max(40).optional().or(z.literal('')),
    subject: z.string().trim().max(80).optional().or(z.literal('')),
    designation: z.string().trim().max(100).optional().or(z.literal('')),
    existingFacultyId: z.string().uuid().optional().or(z.literal('')),
    // Admin-specific
    adminRole: z.enum(['super_admin', 'staff_admin']).default('staff_admin'),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'faculty' && !data.existingFacultyId && !data.subject?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Specify a subject or select an existing faculty profile.',
        path: ['subject'],
      });
    }
  });

export const adminUpdateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s()]{7,18}$/, 'Enter a valid phone number.')
    .optional()
    .or(z.literal('')),
  isActive: z.boolean().optional(),
  mustChangePassword: z.boolean().optional(),
  newTemporaryPassword: z.string().min(8).max(128).optional().or(z.literal('')),
  enrollmentStatus: z.enum(['active', 'paused', 'completed']).optional(),
  facultyCode: z.string().trim().max(40).optional(),
  isPortalActive: z.boolean().optional(),
});

export function normalizeCodeIdentifier(raw: string | undefined | null): string {
  return (raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
}

export function generateStudentRegistrationCode(seedHex: string, year: number = new Date().getFullYear()): string {
  const suffix = seedHex.replace(/[^a-fA-F0-9]/g, '').slice(0, 5).toUpperCase() || '00001';
  return `SAHAR-${year}-${suffix}`;
}

export function generateFacultyCode(seedHex: string): string {
  const suffix = seedHex.replace(/[^a-fA-F0-9]/g, '').slice(0, 4).toUpperCase() || '0001';
  return `FAC-${suffix}`;
}

export function checkPortalRoleMatch(
  actualRole: PortalRole,
  expectedRole: PortalRole,
  isActive: boolean,
): { allowed: true } | { allowed: false; status: 403; error: string } {
  if (!isActive) {
    return {
      allowed: false,
      status: 403,
      error: 'This account has been deactivated. Contact the institute administrator.',
    };
  }
  if (actualRole !== expectedRole) {
    if (expectedRole === 'admin') {
      return {
        allowed: false,
        status: 403,
        error:
          actualRole === 'faculty'
            ? 'Faculty accounts must sign in using the Faculty option or /faculty/login.'
            : 'This account does not have administrator access.',
      };
    }
    if (expectedRole === 'faculty') {
      return {
        allowed: false,
        status: 403,
        error: 'This account does not have Faculty Portal access.',
      };
    }
    return {
      allowed: false,
      status: 403,
      error: 'This account does not have Student Portal access.',
    };
  }
  return { allowed: true };
}
