const AUTO_ARM_KEY = "mp-sound-autoarm-v1";

export function isSoundAutoArmEnabled(): boolean {
  try {
    return localStorage.getItem(AUTO_ARM_KEY) === "1";
  } catch {
    return false;
  }
}

export function setSoundAutoArmEnabled(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(AUTO_ARM_KEY, "1");
    else localStorage.removeItem(AUTO_ARM_KEY);
  } catch {
    // Ignore storage errors
  }
}

/** Attempt to prime an audio element quietly; resolves true if browser allowed playback. */
export async function tryPrimeAudio(
  el: HTMLAudioElement,
  isAlertActive: () => boolean
): Promise<boolean> {
  el.volume = isAlertActive() ? 0.85 : 0.01;
  try {
    await el.play();
    el.volume = 0.85;
    if (!isAlertActive()) {
      el.pause();
      el.currentTime = 0;
    }
    return true;
  } catch {
    return false;
  }
}
