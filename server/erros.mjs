// Erros que podem ser mostrados a quem fez o pedido. "campo" indica o campo do formulário a corrigir.
export class HttpError extends Error {
  constructor(status, message, campo) {
    super(message);
    this.status = status;
    this.campo = campo;
  }
}
export const fail = (status, message, campo) => {
  throw new HttpError(status, message, campo);
};

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Lê um texto do pedido, já sem espaços a mais. Sem "message", o campo é opcional.
export function field(data, key, max, message) {
  const value = typeof data[key] === 'string' ? data[key].trim() : '';
  if (!value && message) fail(400, message, key);
  if (value.length > max) fail(400, `Este campo tem mais de ${max} caracteres.`, key);
  return value;
}
