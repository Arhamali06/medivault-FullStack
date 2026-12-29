/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Address of the server; empty when it answers on the address of the website itself. */
  readonly VITE_API_URL?: string;
}
