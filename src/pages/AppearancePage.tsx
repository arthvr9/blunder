import { useRef, useState, type ReactNode } from 'react';

import { Board } from '@/components/Board';
import { Piece } from '@/components/Piece';
import { PlayerBar } from '@/components/PlayerBar';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { t, useLang } from '@/i18n';
import { cssWorks, currentColors, PIECE_SETS, setLook, THEMES, useLook } from '@/theme';

import { GameTable } from './coach/GameTable';

// Italiana com o cavalo pronto para saltar: mostra peças, último lance, selo e seta de uma vez.
const SAMPLE = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';

type OptionProps = {
  name: string;
  label: string;
  checked: boolean;
  onChoose: () => void;
  children: ReactNode;
};

function Option({ name, label, checked, onChoose, children }: OptionProps) {
  return (
    <label className="grid cursor-pointer grid-cols-[minmax(0,1fr)] justify-items-center gap-1 rounded-md p-1 pb-1.5 text-center text-sm font-semibold hover:bg-raised has-checked:bg-ink has-checked:text-ground has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus">
      <input type="radio" name={name} checked={checked} onChange={onChoose} className="sr-only" />
      {children}
      {label}
    </label>
  );
}

function CssEditor() {
  const { css } = useLook();
  const form = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState(css);
  const [problem, setProblem] = useState(false);
  const apply = (next: string) => {
    setDraft(next);
    setLook({ css: next });
    setProblem(!cssWorks());
  };
  return (
    <form
      ref={form}
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        apply(draft);
      }}
    >
      <Field
        multiline
        label={t('Seu CSS', 'Your CSS')}
        hint={t(
          'Vale no site inteiro, por cima do tema. Cole só CSS de quem você confia.',
          'Applies to the whole site, on top of the theme. Only paste CSS from people you trust.',
        )}
        error={
          problem
            ? t(
                'O navegador não achou nenhuma regra aqui. Confira as chaves { }.',
                'The browser found no rules here. Check your { } braces.',
              )
            : null
        }
        rows={10}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        placeholder={':root {\n  --color-board-light: #f5e6c8;\n  --color-board-dark: #b58863;\n}'}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={draft === css}>
          {t('Aplicar CSS', 'Apply CSS')}
        </Button>
        {draft.trim() === '' && (
          <Button onClick={() => form.current && setDraft(currentColors(form.current))}>
            {t('Partir das cores atuais', 'Start from current colors')}
          </Button>
        )}
        {css !== '' && (
          <Button variant="ghost" onClick={() => apply('')}>
            {t('Apagar CSS', 'Remove CSS')}
          </Button>
        )}
      </div>
      <p className="text-sm text-muted">
        {t(
          'Se algo sumir da tela, abra este endereço para entrar sem o seu CSS:',
          'If something disappears, open this address to load the page without your CSS:',
        )}{' '}
        <strong className="break-all text-ink">{`${location.host}/aparencia?css=off`}</strong>
      </p>
    </form>
  );
}

export function AppearancePage() {
  useLang();
  const { pieces, theme } = useLook();
  return (
    <>
      <title>{t('Aparência | Blunder', 'Appearance | Blunder')}</title>
      <GameTable
        top={<PlayerBar color="b" name={t('Pretas', 'Black')} clock={null} active={false} />}
        board={
          <Board
            fen={SAMPLE}
            lastMove={{ from: 'g8', to: 'f6' }}
            quality="great"
            arrows={[{ from: 'f3', to: 'g5' }]}
          />
        }
        bottom={<PlayerBar color="w" name={t('Brancas', 'White')} clock={null} active />}
      >
        <div className="grid content-start gap-8 p-4 lg:overflow-y-auto lg:p-6">
          <h1 className="text-xl">{t('Aparência', 'Appearance')}</h1>
          <fieldset>
            <legend className="mb-1.5 font-semibold">{t('Peças', 'Pieces')}</legend>
            <div className="grid grid-cols-3 gap-1 sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6">
              {PIECE_SETS.map(({ id, name }) => (
                <Option
                  key={id}
                  name="pecas"
                  label={t(name)}
                  checked={id === pieces}
                  onChoose={() => setLook({ pieces: id })}
                >
                  <span className="flex w-full justify-center rounded-sm bg-board-dark p-1.5">
                    <Piece set={id} color="w" type="q" className="w-1/2 max-w-14" />
                    <Piece set={id} color="b" type="n" className="w-1/2 max-w-14" />
                  </span>
                </Option>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-1.5 font-semibold">{t('Tema', 'Theme')}</legend>
            <div className="grid grid-cols-2 gap-1 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
              {THEMES.map(({ id, name, swatch: [ground, sheet, light, dark] }) => (
                <Option
                  key={id}
                  name="tema"
                  label={t(name)}
                  checked={id === theme}
                  onChoose={() => setLook({ theme: id })}
                >
                  <span
                    className="flex w-full gap-1.5 rounded-sm p-2 ring-1 ring-edge"
                    style={{ background: ground }}
                  >
                    <span
                      className="aspect-square h-12"
                      style={{
                        background: `conic-gradient(${dark} 25%, ${light} 0 50%, ${dark} 0 75%, ${light} 0)`,
                      }}
                    />
                    <span className="flex-1 rounded-sm" style={{ background: sheet }} />
                  </span>
                </Option>
              ))}
            </div>
          </fieldset>
          <CssEditor />
        </div>
      </GameTable>
    </>
  );
}
