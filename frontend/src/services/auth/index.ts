import { apiAuthService } from './apiAuthService';
import type { AuthService } from './authService';

/** The rest of the app only knows the interface, so the way of signing in can change here. */
export const authService: AuthService = apiAuthService;

export { AuthError } from './authError';
export type { AuthService } from './authService';
