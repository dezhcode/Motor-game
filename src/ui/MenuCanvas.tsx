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
      const designHeight = 840;
      const frameWidth = Math.min(1960, Math.max(1450, designHeight * width / height));
      frame.classList.toggle('compact', frameWidth < 1650);
      frame.style.width = `${frameWidth}px`;
      frame.style.setProperty('--front-scale', `${Math.min(width / frameWidth, height / designHeight)}`);
    };
    const observer = new ResizeObserver(fit);
    observer.observe(host);
    fit();
    return () => observer.disconnect();
  }, []);
  return <div className="front-frame rally-ui" ref={ref}>{children}</div>;
}
