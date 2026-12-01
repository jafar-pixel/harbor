/** Harbor's desktop-only branches import Tauri plugins; they are never reached on Apple devices. */
export const fetch = (): never => {
  throw new Error("Not available on this device");
};
export const invoke = fetch;
export const listen = fetch;
