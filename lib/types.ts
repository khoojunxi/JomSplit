// KiraKira data model. Money is always integer cents (sen) to avoid rounding bugs.

export type Currency = "MYR" | "SGD" | "THB" | "JPY";

export interface PayInfo {
  label?: "DuitNow" | "TNG" | "Bank" | "Other";
  accountText?: string; // e.g. phone number or account number the person chose to share
  qrImage?: string; // small data URL (JPEG/PNG) of their own DuitNow / TNG QR
}

export interface Member {
  id: string;
  name: string;
  payInfo?: PayInfo;
}

export interface Room {
  id: string;
  name: string;
  currency: Currency; // home currency everything is settled in
  createdAt: string;
  members: Member[];
}

export interface Item {
  id: string;
  name: string;
  qty: number;
  lineCents: number; // price for the whole line (qty × unit)
}

export interface Charges {
  serviceCents: number; // e.g. 10% service charge
  taxCents: number; // e.g. 6% SST
  roundingCents: number; // can be negative
  otherCents: number; // discounts (negative) or extra fees
}

export interface Bill {
  id: string;
  title: string;
  paidBy: string; // member id
  currency: Currency;
  fxToHome: number; // 1 unit of bill currency = fxToHome units of room currency (1 for same currency)
  fxSource?: "live" | "manual";
  items: Item[];
  charges: Charges;
  totalCents: number; // the receipt's real total, in bill currency
  createdAt: string;
}

/** Claims for one room: `${billId}:${itemId}` → member ids who shared that item. */
export type Claims = Record<string, string[]>;

export interface Payment {
  id: string;
  from: string;
  to: string;
  cents: number; // room currency
  paidAt: string;
  proofImage?: string;
}

export interface RoomState {
  room: Room;
  bills: Bill[];
  claims: Claims;
  payments: Payment[];
}

export const claimKey = (billId: string, itemId: string) => `${billId}:${itemId}`;
