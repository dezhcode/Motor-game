import { useLayoutEffect, useRef, type ReactNode } from 'react';

export function MenuCanvas({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const frame = ref.current;
    const host = frame?.parentElement;
    if (!frame || !host) return;
    const fit = () => {
      const { clientWidth: width, clientHeight: height } = host;
      if (!width || !height) return;
      const frameWidth = Math.min(1830, Math.max(1440, 810 * width / height));
      frame.style.width = `${frameWidth}px`;
      frame.style.setProperty('--front-scale', `${Math.min(width / frameWidth, height / 810)}`);
    };
    const observer = new ResizeObserver(fit);
    observer.observe(host);
    fit();
    return () => observer.disconnect();
  }, []);
  return <div className="front-frame" ref={ref}>{children}</div>;
}
