export async function api(path, { method = 'GET', data, file } = {}) {
  let res;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      headers: data ? { 'Content-Type': 'application/json' } : undefined,
      body: file ?? (data && JSON.stringify(data)),
    });
  } catch {
    throw new Error('Sem ligação. Verifica a internet e tenta de novo.');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) {
    throw Object.assign(new Error(body?.erro ?? 'O servidor não respondeu. Tenta de novo.'), { status: res.status, campo: body?.campo });
  }
  return body;
}

export const imageUrl = (image) => `/imagens/${image.ficheiro}`;
export const votes = (n) => `${n.toLocaleString('pt-PT')} ${n === 1 ? 'voto' : 'votos'}`;
