import 'react';

// Variáveis CSS em `style`, usadas para passar tempos e distâncias às animações.
declare module 'react' {
  interface CSSProperties {
    [name: `--${string}`]: string | undefined;
  }
}
