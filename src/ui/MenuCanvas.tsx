import { useLayoutEffect, useRef, type ReactNode } from 'react';

export function MenuCanvas({ children, full = false, maxWidth = 1960 }: { children: ReactNode; full?: boolean; maxWidth?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const frame = ref.current;
    const host = frame?.parentElement;
    if (!frame || !host) return;
    const fit = () => {
      const { clientWidth: width, clientHeight: height } = host;
      if (!width || !height) return;
      const designHeight = 840;
      const frameWidth = full ? Math.max(1520, designHeight * width / height)
        : Math.min(maxWidth, Math.max(1450, designHeight * width / height));
      const scale = Math.min(width / frameWidth, height / designHeight);
      if (full) {
        frame.style.height = `${height / scale}px`;
        frame.style.setProperty('--inverse-scale', String(1 / scale));
      }
      frame.classList.toggle('compact', frameWidth < (full ? 1700 : 1650));
      frame.style.width = `${frameWidth}px`;
      frame.style.setProperty('--front-scale', String(scale));
    };
    const observer = new ResizeObserver(fit);
    observer.observe(host);
    fit();
    return () => observer.disconnect();
  }, [full, maxWidth]);
  return <div className="front-frame rally-ui" ref={ref}>{children}</div>;
}
