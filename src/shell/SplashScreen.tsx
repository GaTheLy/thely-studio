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
const SPLASH_DURATION_MS = 2850;
const REDUCED_DURATION_MS = 900;

// Pixel-traced vector geometry of the 6 folded-prism ribbons in public/thely-mark.png (viewBox 0 0 237 268)
const GA_PATHS = {
  topLeftArm:
    'M77.2 107.2L15.3 169.3L11.3 176.3L10.9 179.9L10.1 182.1L10.1 184.9L12.9 194.0L12.2 194.6L7.8 190.2L5.3 186.7L2.0 177.0L2.1 119.1L3.3 114.3L8.8 104.8L89.8 23.8L93.3 21.3L97.3 19.3L106.0 17.0L166.6 17.3L166.2 18.2Z',
  bottomLeftFold:
    'M22.3 172.3L24.7 171.7L29.3 168.3L31.7 167.7L38.7 163.7L44.6 159.6L45.8 157.4L97.2 208.8L97.6 209.8L76.2 231.2L70.7 234.7L65.9 235.9L58.1 235.9L54.3 234.7L50.8 232.4L49.2 232.6L13.4 196.8L13.6 195.2L12.3 192.7L10.1 184.9L10.1 182.1L11.1 179.1L11.4 178.4L17.7 175.7Z',
  greenCrease:
    'M35.3 165.3L31.7 167.7L29.3 168.3L24.7 171.7L22.3 172.3L17.7 175.7L12.9 177.9L11.4 177.6L11.3 176.3L15.8 168.8L35.3 149.3L36.9 149.1L38.2 149.8L44.2 155.8L45.0 158.0L44.6 159.6Z',
  centerDiagonal:
    'M122.2 115.2L133.2 104.2L134.4 102.4L138.2 99.2L139.4 97.4L141.2 96.2L148.2 89.4L149.8 89.6L154.1 88.1L164.9 88.1L168.7 89.3L173.7 92.3L178.7 97.3L182.9 107.1L182.9 123.9L182.2 125.2L148.8 158.8L147.6 160.6L145.8 161.8L115.2 192.2L114.2 192.6L85.8 164.2L83.1 158.0L84.3 153.3L86.8 149.8L116.8 119.8L119.2 118.2Z',
  rightArch:
    'M136.2 171.2L145.8 161.8L147.1 161.1L148.7 161.3L150.4 163.6L152.2 164.8L153.4 166.6L155.2 167.8L160.2 172.8L161.8 175.2L180.8 194.2L182.0 194.9L182.9 193.9L182.9 107.1L178.7 97.3L174.2 92.8L170.7 90.3L164.9 88.1L154.1 88.1L151.9 88.9L150.4 88.3L155.3 85.3L163.1 83.1L202.0 83.0L211.7 85.3L219.7 89.3L224.2 92.8L230.7 101.3L232.7 105.3L235.0 113.0L235.0 240.0L233.7 243.7L231.6 246.6L226.7 249.7L221.9 250.9L179.4 250.7L181.7 247.7L183.0 244.0L183.0 198.0L182.2 196.4L135.2 243.2L130.7 246.7L126.7 248.7L122.9 249.9L118.1 250.1L115.0 251.0L79.1 250.9L70.3 248.7L60.8 243.2L52.8 235.2L52.4 234.3L58.1 235.9L65.9 235.9L70.7 234.7L75.7 231.7Z',
  bottomRightShadow:
    'M156.8 235.2L150.4 228.2L181.8 196.8L182.7 196.4L183.0 244.0L181.7 247.7L177.9 251.9L176.1 251.9L172.3 250.7Z',
} as const;

/** Animated 60fps vector SVG of the TheLy "Ga" folded prism unfolding ribbon-by-ribbon. */
function AnimatedGaMark({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <svg
      viewBox="0 0 237 268"
      width={MARK_WIDTH}
      height={LOCKUP_HEIGHT}
      aria-hidden
      className="shrink-0 overflow-visible"
    >
      {/* Back/shadow folds render behind the primary bright ribbons */}
      <motion.path
        d={GA_PATHS.bottomLeftFold}
        className="fill-ink-3 stroke-ink-3"
        strokeWidth={0.5}
        strokeLinejoin="round"
        initial={reducedMotion ? { opacity: 1 } : { opacity: 0, x: -24, y: -24 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={reducedMotion ? { duration: 0 } : { delay: 0.28, duration: 0.44, ease: EASE_OUT_EXPO }}
      />
      <motion.path
        d={GA_PATHS.centerDiagonal}
        className="fill-ink-3 stroke-ink-3"
        strokeWidth={0.5}
        strokeLinejoin="round"
        initial={reducedMotion ? { opacity: 1 } : { opacity: 0, x: -26, y: 26 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={reducedMotion ? { duration: 0 } : { delay: 0.46, duration: 0.46, ease: EASE_OUT_EXPO }}
      />
      <motion.path
        d={GA_PATHS.bottomRightShadow}
        className="fill-ink-3 stroke-ink-3"
        strokeWidth={0.5}
        strokeLinejoin="round"
        initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reducedMotion ? { duration: 0 } : { delay: 0.76, duration: 0.34, ease: EASE_OUT_EXPO }}
      />

      {/* Emerald green corner crease pops cleanly into the left fold */}
      <motion.path
        d={GA_PATHS.greenCrease}
        className="fill-cta stroke-cta"
        strokeWidth={0.5}
        strokeLinejoin="round"
        style={{ transformOrigin: '28px 163px' }}
        initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.35 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={reducedMotion ? { duration: 0 } : { delay: 0.4, duration: 0.36, ease: EASE_OUT_EXPO }}
      />

      {/* Primary ribbons: top-left arm sweeps down-left first, then right arch locks the prism closed */}
      <motion.path
        d={GA_PATHS.topLeftArm}
        className="fill-ink stroke-ink"
        strokeWidth={0.5}
        strokeLinejoin="round"
        initial={reducedMotion ? { opacity: 1 } : { opacity: 0, x: 34, y: -34 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={reducedMotion ? { duration: 0 } : { delay: 0.05, duration: 0.48, ease: EASE_OUT_EXPO }}
      />
      <motion.path
        d={GA_PATHS.rightArch}
        className="fill-ink stroke-ink"
        strokeWidth={0.5}
        strokeLinejoin="round"
        initial={reducedMotion ? { opacity: 1 } : { opacity: 0, x: -18, y: 20 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={reducedMotion ? { duration: 0 } : { delay: 0.58, duration: 0.48, ease: EASE_OUT_EXPO }}
      />
    </svg>
  );
}

/**
 * Brief launch screen shown once when opening TheLy:
 * 1. The vector "Ga" folded prism unfolds ribbon-by-ribbon dead center.
 * 2. The assembled emblem glides smoothly to the left.
 * 3. The "TheLy" wordmark wipes and slides in beside it, holds briefly, then fades out.
 */
export function SplashScreen() {
  const { theme } = useTheme();
  const reducedMotion = useReducedMotion() ?? false;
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
            {/* Step 1 + 2: Animated vector "Ga" prism unfolds at center, then glides smoothly left */}
            <motion.div
              className="shrink-0"
              initial={reducedMotion ? { opacity: 0, x: 0 } : { x: MARK_CENTER_X }}
              animate={reducedMotion ? { opacity: 1, x: 0 } : { x: 0 }}
              transition={
                reducedMotion
                  ? { duration: 0.35, ease: EASE_OUT_EXPO }
                  : { delay: 1.18, duration: 0.74, ease: EASE_OUT_EXPO }
              }
            >
              <AnimatedGaMark reducedMotion={reducedMotion} />
            </motion.div>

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
                  : { delay: 1.38, duration: 0.74, ease: EASE_OUT_EXPO }
              }
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
