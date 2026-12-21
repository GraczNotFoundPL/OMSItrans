import { BusFront } from 'lucide-react';
import { useEffect, useState } from 'react';

interface FastImageProps {
  src: string;
  alt: string;
  className?: string;
  aspectClass?: string;
  priority?: boolean;
  fit?: 'cover' | 'contain';
  fallbackTitle?: string;
}

export function FastImage({
  src,
  alt,
  className = '',
  aspectClass = 'aspect-[16/10]',
  priority = false,
  fit = 'cover',
  fallbackTitle,
}: FastImageProps) {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setErrored(false);
  }, [src]);

  return (
    <div
      className={`relative overflow-hidden bg-slate-200 dark:bg-[#171B23] ${aspectClass} ${className}`}
    >
      {!loaded && !errored && (
        <div className="img-skeleton absolute inset-0" aria-hidden="true" />
      )}

      {!errored ? (
        <img
          src={src}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          decoding={priority ? 'sync' : 'async'}
          fetchPriority={priority ? 'high' : 'auto'}
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setErrored(true)}
          className={`h-full w-full ${
            fit === 'contain' ? 'object-contain' : 'object-cover'
          } transition-opacity duration-200 ${loaded ? 'opacity-100' : 'opacity-0'}`}
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-100 to-slate-200 dark:from-[#13161C] dark:to-[#1C212B] p-4 text-center">
          <BusFront className="h-7 w-7 text-slate-400 dark:text-slate-500" aria-hidden="true" />
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 line-clamp-2">
            {fallbackTitle || alt}
          </span>
        </div>
      )}
    </div>
  );
}
