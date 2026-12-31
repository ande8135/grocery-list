/** Sign-in accounts, which live outside the database. */
export interface Identity {
  /** Removes the sign-in account. Succeeds if it's already gone, so deletion can be retried. */
  deleteUser(username: string): Promise<void>;
}
