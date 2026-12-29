import type { Pass } from "./pass";

/**
 * Screens only so far: the server that confirms a Groble payment and keeps the pass is not built.
 * Until it is, this stays false and nobody sees 이용권 관리, so nobody can pay for nothing.
 */
export const PASS_READY: boolean = false;

const NEVER_BOUGHT: Pass = { freeUsed: false, endsAt: null };

/** The signed-in person's pass. */
export const usePass = (): Pass => NEVER_BOUGHT;

/** Opens the Groble payment window. */
export const openPayment = (): void => {};

/** Asks the server again; true once it has confirmed the payment (PRD §4.6: never before that). */
export const checkPayment = async (): Promise<boolean> => false;
