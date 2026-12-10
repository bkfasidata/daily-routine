/** Sub-path the app is served from ("" normally, "/daily-routine" on GitHub Pages). */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";
/** True for the static GitHub Pages build (no server routes such as /api/ai). */
export const IS_STATIC_EXPORT = process.env.NEXT_PUBLIC_STATIC_EXPORT === "true";
/** Prefix a public asset path (e.g. "/icon.svg") with the base path. */
export const asset = (path: string) => `${BASE_PATH}${path}`;
