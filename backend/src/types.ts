export const MAX_LISTS_PER_HOUSEHOLD = 10;
/** Checked items count too, until they're cleared. */
export const MAX_ITEMS_PER_LIST = 100;
export const INVITE_TTL_SECONDS = 7 * 24 * 60 * 60;

export type Role = "owner" | "member";

export interface Item {
  id: string;
  name: string;
  checked: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ItemPatch {
  name?: string;
  checked?: boolean;
}

/** The signed-in person, taken from the verified Cognito ID token. */
export interface AuthUser {
  userId: string;
  /** Cognito's username, which isn't the same as userId for Google sign-ins. */
  username: string;
  email: string;
  name: string;
}

export interface User extends Omit<AuthUser, "username"> {
  createdAt: string;
  /** Set once a user creates a household; never cleared (a user can only ever own one). */
  ownedHouseholdId?: string;
  /** Set when account deletion starts, so a token that's still valid can't recreate the profile. */
  deletedAt?: string;
}

export interface Household {
  id: string;
  name: string;
  ownerId: string;
  createdAt: string;
  listCount: number;
}

/** A person's membership of a household (stored on the household side). */
export interface Member {
  householdId: string;
  userId: string;
  name: string;
  email: string;
  role: Role;
  joinedAt: string;
}

/** The same membership seen from the user side, for "which households am I in". */
export interface Membership {
  householdId: string;
  householdName: string;
  role: Role;
  joinedAt: string;
}

export interface GroceryList {
  id: string;
  householdId: string;
  name: string;
  createdAt: string;
}

export interface Invite {
  token: string;
  householdId: string;
  householdName: string;
  invitedBy: string;
  createdAt: string;
  /** Epoch seconds. Also the DynamoDB TTL attribute. */
  expiresAt: number;
}
