import { useGame } from "./store";
export function captureMouse(e?: MouseEvent) {
  // Clicks on menus, HUD buttons and links must stay clickable.
  const target = e?.target;
  if (
    target instanceof Element &&
    target.closest("button,a,input,select,textarea,label,.modal,.scrim,[role='dialog']")
  )
    return;
  const canvas = document.querySelector("canvas");
  if (
    canvas &&
    useGame.getState().mode === "exploring" &&
    document.pointerLockElement !== canvas
  ) {
    try {
      const result = canvas.requestPointerLock();
      result?.catch(() => {});
    } catch {}
  }
}
