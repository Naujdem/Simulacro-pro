import { cleanDeckName } from './api';
import { labelOf } from './decks';
import { FICHA_SIZE, isNumbered, mazoOf, nextFicha, openFicha, type Mazo } from './fichas';

interface Props {
  mazos: Map<string, Mazo>;
  /** Destino elegido: "Mazo::Ficha N", o solo "Mazo" para las palabras sueltas. */
  value: string;
  onChange: (deck: string) => void;
  /** No dejar elegir las fichas que ya tienen 6 palabras. */
  blockFull?: boolean;
}

const box = 'w-full rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-600 dark:bg-slate-800';

export default function FichaPicker({ mazos, value, onChange, blockFull }: Props) {
  const mazo = mazoOf(value);
  const info = mazos.get(mazo);
  const names = [...new Set([...mazos.keys(), mazo])].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  const fichas = info?.fichas ?? [];
  // Una ficha recién nombrada puede no estar todavía en la lista: no es "nueva"
  const isNewFicha = isNumbered(value) && !fichas.some((f) => f.name === value);
  const unlisted = value !== mazo && !isNewFicha && !fichas.some((f) => f.name === value);
  const next = isNewFicha ? value : nextFicha(mazo, info);

  const chooseMazo = (chosen: string) => {
    const name = chosen === '__new' ? cleanDeckName(window.prompt('Nombre del nuevo mazo:') ?? '') : chosen;
    if (name) onChange(openFicha(name, mazos.get(name)));
  };

  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="block min-w-0">
        <span className="mb-1 block text-sm font-bold text-slate-500">Mazo</span>
        <select value={mazo} onChange={(e) => chooseMazo(e.target.value)} className={box}>
          {names.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
          <option value="__new">+ Nuevo mazo…</option>
        </select>
      </label>
      <label className="block min-w-0">
        <span className="mb-1 block text-sm font-bold text-slate-500">Ficha</span>
        <select value={value} onChange={(e) => onChange(e.target.value)} className={box}>
          {fichas.map((f) => (
            <option key={f.name} value={f.name} disabled={blockFull && f.count >= FICHA_SIZE}>
              {labelOf(f.name)} ({f.count}/{FICHA_SIZE})
            </option>
          ))}
          {unlisted && <option value={value}>{labelOf(value)}</option>}
          <option value={next}>+ Ficha nueva</option>
          {!!info?.loose && <option value={mazo}>Sin ficha ({info.loose})</option>}
        </select>
      </label>
    </div>
  );
}
