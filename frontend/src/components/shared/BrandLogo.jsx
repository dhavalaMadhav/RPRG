import { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import blackLogo from '../../assets/rprg-logo-black.png';
import whiteLogo from '../../assets/rprg-logo-white.png';
import horizontalBlackLogo from '../../assets/rprg-logo-horizontal-black.png';
import noTextBlackLogo from '../../assets/rprg-logo-no-text-black.png';
import noTextWhiteLogo from '../../assets/rprg-logo-no-text-white.png';

function useDocumentDarkMode() {
  const [isDark, setIsDark] = useState(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const root = document.documentElement;
    const sync = () => setIsDark(root.classList.contains('dark'));
    sync();

    if (typeof MutationObserver === 'undefined') return undefined;
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return isDark;
}

export function BrandLogo({
  alt = 'RPRG Law Firm',
  className = 'h-10 w-auto',
  forceTheme = null,
  layout = 'stacked',
}) {
  const isDocDark = useDocumentDarkMode();
  const useWhite = forceTheme ? forceTheme === 'dark' : isDocDark;

  if (layout === 'horizontal') {
    return (
      <img
        src={horizontalBlackLogo}
        alt={alt}
        className={clsx(
          'object-contain select-none shrink-0',
          useWhite && 'brightness-0 invert',
          className
        )}
      />
    );
  }

  if (layout === 'icon') {
    return (
      <img
        src={useWhite ? noTextWhiteLogo : noTextBlackLogo}
        alt={alt}
        className={clsx('object-contain select-none shrink-0', className)}
      />
    );
  }

  return (
    <img
      src={useWhite ? whiteLogo : blackLogo}
      alt={alt}
      className={clsx('object-contain select-none shrink-0', className)}
    />
  );
}
