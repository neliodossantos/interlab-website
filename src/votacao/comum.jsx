import { useState } from 'react';
import Dialog from './Dialog.jsx';

// Reduz fotografias grandes antes do envio, para pouparem dados a quem vota no telemóvel.
export async function shrink(file, max = 1600, fallback = 'image/jpeg') {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('Não foi possível ler a imagem. Usa um ficheiro JPG, PNG ou WebP.');
  });
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((blob) => {
    // O Safari não cria WebP e devolveria um PNG enorme: nesse caso usa o formato alternativo.
    if (blob?.type === 'image/webp') resolve(blob);
    else canvas.toBlob((other) => resolve(other ?? file), fallback, 0.84);
  }, 'image/webp', 0.84));
}

export function Confirm({ title, text, action, danger, word, tied, onConfirm, onClose }) {
  const [typed, setTyped] = useState('');
  const [chosen, setChosen] = useState(null);
  const [error, setError] = useState('');
  const submit = async (event) => {
    event.preventDefault();
    try {
      await onConfirm(chosen);
    } catch (e) {
      setError(e.message);
    }
  };
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={submit}>
        <p>{text}</p>
        {tied && (
          <fieldset className="org-set">
            <legend>Projetos empatados</legend>
            {tied.map((p) => (
              <label className={`radio ${chosen === p.id ? 'is-checked' : ''}`} key={p.id}>
                <input type="radio" name="vencedor" checked={chosen === p.id} onChange={() => setChosen(p.id)} />
                {p.nome}
              </label>
            ))}
          </fieldset>
        )}
        {word && (
          <div className="field">
            <label htmlFor="confirmar">Escreve {word} para confirmar</label>
            <input id="confirmar" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </div>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog__actions">
          <button type="submit" className={`btn ${danger ? 'btn--danger' : 'btn--primary'}`}
            disabled={(word && typed !== word) || (tied && !chosen)}>{action}</button>
          <button type="button" className="btn btn--outline" onClick={onClose}>Cancelar</button>
        </div>
      </form>
    </Dialog>
  );
}
