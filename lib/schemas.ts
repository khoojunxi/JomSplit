// Request validation for the API routes (zod). Shared limits keep the database small.

import { z } from "zod";

export const CURRENCIES = ["MYR", "SGD", "THB", "JPY"] as const;
const cents = z.number().int().min(-10_000_000).max(10_000_000);
const name = z.string().trim().min(1).max(40);
// Images arrive already shrunk by the phone; ~300 KB of base64 at most.
const image = z
  .string()
  .max(400_000)
  .regex(/^data:image\/(jpeg|png|webp);base64,/, "must be a JPEG/PNG/WebP image");

export const CreateRoom = z.object({
  name: z.string().trim().min(1).max(60),
  currency: z.enum(CURRENCIES).default("MYR"),
  yourName: name,
});

export const AddMember = z.object({ name });

export const UpdateMember = z.object({
  id: z.string().min(1).max(40),
  name: name.optional(),
  payInfo: z
    .object({
      label: z.enum(["DuitNow", "TNG", "Bank", "Other"]).optional(),
      accountText: z.string().trim().max(60).optional(),
      qrImage: image.optional(),
    })
    .optional(),
});

export const NewBill = z.object({
  title: z.string().trim().min(1).max(80),
  paidBy: z.string().min(1).max(40),
  currency: z.enum(CURRENCIES),
  fxToHome: z.number().positive().max(10_000),
  fxSource: z.enum(["live", "manual"]).optional(),
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(80),
        qty: z.number().int().min(1).max(999),
        lineCents: cents,
      })
    )
    .min(1)
    .max(80),
  charges: z.object({ serviceCents: cents, taxCents: cents, roundingCents: cents, otherCents: cents }),
  totalCents: cents,
});

export const Claim = z.object({
  billId: z.string().min(1).max(40),
  itemId: z.string().min(1).max(40),
  memberId: z.string().min(1).max(40),
  on: z.boolean(),
});

export const NewPayment = z.object({
  from: z.string().min(1).max(40),
  to: z.string().min(1).max(40),
  cents: z.number().int().positive().max(10_000_000),
  proofImage: image.optional(),
});
