'use client';
import { createContext, useEffect, useRef, useState } from 'react';

// Lets an ActionForm inside the popup close it after a successful save.
export const ModalDone = createContext(null);

export default function Modal({ label, title = label, children, buttonClass = 'btn', defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const [toast, setToast] = useState('');
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    ref.current.showModal();
    ref.current.querySelector('input:not([type=hidden]), select')?.focus();
  }, [open]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  function close() {
    setOpen(false);
    // Opened from a link like /payments?customer=1: do not reopen on refresh.
    if (defaultOpen) window.history.replaceState(null, '', window.location.pathname);
  }

  return (
    <>
      <button type="button" className={buttonClass} onClick={() => setOpen(true)}>{label}</button>
      {open && (
        <dialog ref={ref} className="modal" aria-label={title} onClose={close}>
          <div className="modal-head">
            <h2>{title}</h2>
            <button type="button" className="close" aria-label="Close" onClick={close}>×</button>
          </div>
          <ModalDone.Provider value={(message) => { close(); setToast(message); }}>{children}</ModalDone.Provider>
        </dialog>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
