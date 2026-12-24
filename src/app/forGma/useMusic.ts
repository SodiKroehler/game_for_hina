import { useEffect } from "react";

/** Loops the music. iPads only allow sound after a touch, so it starts on the
 *  first tap anywhere, and pauses whenever the garden isn't on screen. */
export function useMusic(src: string) {
  useEffect(() => {
    const audio = new Audio(src);
    audio.loop = true;
    audio.preload = "auto";
    let started = false;

    const play = () => {
      if (document.hidden || !audio.paused) return;
      audio.play().then(() => { started = true; }, () => { /* not allowed yet: next tap retries */ });
    };
    const onVisibility = () => {
      if (document.hidden) audio.pause();
      else if (started) play();
    };
    // every tap retries, so it also recovers after a call or an alarm
    document.addEventListener("click", play);
    document.addEventListener("touchend", play);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("click", play);
      document.removeEventListener("touchend", play);
      document.removeEventListener("visibilitychange", onVisibility);
      audio.pause();
      audio.removeAttribute("src");
    };
  }, [src]);
}
