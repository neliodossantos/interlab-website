import { useEffect, useRef } from 'react';
import { CloseIcon } from '../App.jsx';

// Usa o <dialog> nativo: prende o foco, fecha com Escape e devolve o foco ao botão de origem.
export default function Dialog({ title, onClose, children }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    document.body.classList.add('modal-open');
    return () => {
      dialog.close();
      document.body.classList.remove('modal-open');
    };
  }, []);

  return (
    <dialog
      className="dialog"
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="dialog__body">
        <button type="button" className="modal__close" onClick={onClose} aria-label="Fechar">
          <CloseIcon />
        </button>
        <h2 id="dialog-title">{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
