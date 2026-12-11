import { z } from "zod";
import { makeT } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";

/** Auth schemas with locale-aware error messages (used in the auth server actions). */
export function authValidation(locale: Locale) {
  const t = makeT(locale);
  const email = z
    .string()
    .trim()
    .toLowerCase()
    .email(t("validation.emailInvalid"));
  return {
    signup: z.object({
      name: z
        .string()
        .trim()
        .min(1, t("validation.nameRequired"))
        .max(80, t("validation.nameMax")),
      email,
      password: z.string().min(8, t("validation.passwordMin")).max(200),
    }),
    login: z.object({
      email,
      password: z.string().min(1, t("validation.passwordRequired")),
    }),
    email,
    newPassword: z.string().min(8, t("validation.passwordMin")).max(200),
  };
}

// ---- Auth ----
export const signupSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email");

export const newPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(200);

// ---- Boards ----
export const boardNameSchema = z.string().trim().min(1, "Name is required").max(120);

// ---- Columns ----
export const columnNameSchema = z.string().trim().min(1, "Name is required").max(80);

// ---- Cards ----
export const cardTitleSchema = z.string().trim().min(1, "Title is required").max(200);
export const cardDescriptionSchema = z.string().trim().max(5000).optional();

// ---- Labels ----
export const labelNameSchema = z.string().trim().min(1, "Name is required").max(40);
// Hex color like #a1b2c3
export const labelColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a hex value like #3b82f6");

// ---- Comments ----
export const commentBodySchema = z
  .string()
  .trim()
  .min(1, "Comment can't be empty")
  .max(5000);

// ---- Checklist ----
export const checklistTextSchema = z
  .string()
  .trim()
  .min(1, "Item can't be empty")
  .max(500);

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
