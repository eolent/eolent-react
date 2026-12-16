/// <reference types="vite/client" />

/** The id of this build (vite.config.ts): the shell compares it with the deployed version.json. */
declare const __EOLENT_BUILD_ID__: string;

interface ImportMetaEnv {
  //#if (AuthOwn)
  readonly VITE_LOGIN_PATH?: string;
  //#elseif (AuthProxy)
  readonly VITE_LOGIN_URL?: string;
  readonly VITE_LOGOUT_URL?: string;
  //#else
  readonly VITE_AUTHORITY: string;
  readonly VITE_CLIENT_ID: string;
  readonly VITE_SCOPE: string;
  //#endif
}
