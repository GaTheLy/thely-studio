import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useTheme } from '../hooks/useTheme';
import { publicAssetUrl } from '../ui/BrandIcons';

// Exact proportions derived from public/thely-wordmark.png (785x268: mark 237px, gap 58px, wordmark 458px)
const LOCKUP_HEIGHT = 76;
const MARK_WIDTH = Math.round((237 / 268) * LOCKUP_HEIGHT); // 67px
const LOCKUP_GAP = Math.round((58 / 268) * LOCKUP_HEIGHT); // 16px
const TEXT_WIDTH = Math.round((458 / 268) * LOCKUP_HEIGHT); // 130px
const TOTAL_WIDTH = MARK_WIDTH + LOCKUP_GAP + TEXT_WIDTH; // 213px
/** Horizontal offset placing the mark dead-center inside the centered lockup container. */
const MARK_CENTER_X = TOTAL_WIDTH / 2 - MARK_WIDTH / 2; // 73px

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];
const SPLASH_DURATION_MS = 2550;
const REDUCED_DURATION_MS = 900;

/**
 * Brief launch screen shown once when opening TheLy:
 * 1. The [Ga] emblem fades in dead center.
 * 2. The emblem glides smoothly to the left.
 * 3. The "TheLy" wordmark reveals right beside it to form the full lockup, then fades out.
 */
export function SplashScreen() {
  const { theme } = useTheme();
  const reducedMotion = useReducedMotion();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const duration = reducedMotion ? REDUCED_DURATION_MS : SPLASH_DURATION_MS;
    const timer = window.setTimeout(() => setVisible(false), duration);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setVisible(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [reducedMotion]);

  const markSrc = publicAssetUrl(theme === 'dark' ? 'thely-mark.png' : 'thely-mark-light.png');
  const textSrc = publicAssetUrl(theme === 'dark' ? 'thely-text.png' : 'thely-text-light.png');

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="status"
          aria-label="Opening TheLy"
          onClick={() => setVisible(false)}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.015 }}
          transition={{ duration: 0.48, ease: EASE_OUT_EXPO }}
          className="fixed inset-0 z-50 flex select-none items-center justify-center bg-bg"
        >
          <div
            className="relative flex items-center"
            style={{ width: TOTAL_WIDTH, height: LOCKUP_HEIGHT, gap: LOCKUP_GAP }}
          >
            {/* Step 1 + 2: [Ga] mark fades in dead-center, holds briefly, then glides left */}
            <motion.img
              src={markSrc}
              alt=""
              aria-hidden
              draggable={false}
              style={{ width: MARK_WIDTH, height: LOCKUP_HEIGHT }}
              className="shrink-0 object-contain"
              initial={
                reducedMotion
                  ? { opacity: 0, x: 0, scale: 0.98 }
                  : { opacity: 0, x: MARK_CENTER_X, scale: 0.86 }
              }
              animate={
                reducedMotion
                  ? { opacity: 1, x: 0, scale: 1 }
                  : {
                      opacity: [0, 1, 1, 1],
                      scale: [0.86, 1, 1, 1],
                      x: [MARK_CENTER_X, MARK_CENTER_X, MARK_CENTER_X, 0],
                    }
              }
              transition={
                reducedMotion
                  ? { duration: 0.35, ease: EASE_OUT_EXPO }
                  : {
                      duration: 1.7,
                      times: [0, 0.38, 0.53, 1],
                      ease: [EASE_OUT_EXPO, 'linear', EASE_OUT_EXPO],
                    }
              }
            />

            {/* Step 3: "TheLy" wordmark wipes & glides in smoothly as the mark settles left */}
            <motion.img
              src={textSrc}
              alt="TheLy"
              draggable={false}
              style={{ width: TEXT_WIDTH, height: LOCKUP_HEIGHT }}
              className="shrink-0 object-contain"
              initial={
                reducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, x: -18, clipPath: 'inset(0 100% 0 0)' }
              }
              animate={
                reducedMotion
                  ? { opacity: 1 }
                  : { opacity: 1, x: 0, clipPath: 'inset(0 0% 0 0)' }
              }
              transition={
                reducedMotion
                  ? { duration: 0.35, ease: EASE_OUT_EXPO }
                  : { delay: 1.15, duration: 0.75, ease: EASE_OUT_EXPO }
              }
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
