// Inscrições, pedidos de parceria e parceiros publicados.
import { EMAIL, fail, field } from './erros.mjs';

const PHONE = /^[+\d][\d\s-]{7,16}$/;
const YEARS = ['1.º ano', '2.º ano', '3.º ano', '4.º ano', '5.º ano'];

function contact(data, phoneRequired) {
  const email = field(data, 'email', 120, 'Escreve um email válido.').toLowerCase();
  if (!EMAIL.test(email)) fail(400, 'Escreve um email válido.', 'email');
  const telefone = field(data, 'telefone', 20, phoneRequired && 'Escreve um número de telefone válido.');
  if (telefone && !PHONE.test(telefone)) fail(400, 'Escreve um número de telefone válido.', 'telefone');
  return { email, telefone };
}

// Só aceita endereços http(s): o valor acaba num link público.
function webAddress(data, key) {
  const value = field(data, key, 300);
  if (!value) return '';
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`);
    if (['http:', 'https:'].includes(url.protocol) && url.hostname.includes('.')) return url.href;
  } catch { /* tratado abaixo */ }
  return fail(400, 'Escreve um endereço válido, por exemplo empresa.com.', key);
}

// Aspas sempre, e um apóstrofo antes do que o Excel leria como fórmula.
const cell = (value) => {
  const text = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(text) && !/^\+?[\d\s-]+$/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
};

export function createRecords({ database, limiter, imageName }) {
  // Generoso, porque uma universidade inteira pode sair pelo mesmo IP.
  const sends = limiter('formularios', 200, 60 * 60_000);
  const guard = async (ip) => {
    if (await sends.blocked(ip)) fail(429, 'Há demasiados envios a partir desta rede. Tenta de novo mais tarde.');
    await sends.hit(ip);
  };

  function partner(data) {
    const logo = field(data, 'logo', 60);
    if (logo && !imageName.test(logo)) fail(400, 'O logótipo é inválido.', 'logo');
    return [
      field(data, 'nome', 100, 'Escreve o nome do parceiro.'),
      field(data, 'tipo', 60, 'Indica o tipo de parceria.'),
      logo,
      webAddress(data, 'url'),
      data.publicado ? 1 : 0,
    ];
  }

  return {
    async register(data, ip) {
      const nome = field(data, 'nome', 120, 'Escreve o teu nome completo.');
      const estudante = field(data, 'estudante', 12, 'Escreve o teu ID de estudante.');
      if (!/^\d{3,12}$/.test(estudante)) fail(400, 'O ID tem de ter só números (3 a 12 algarismos).', 'estudante');
      const { email, telefone } = contact(data, true);
      const faculdade = field(data, 'faculdade', 120, 'Indica a tua faculdade.');
      const curso = field(data, 'curso', 120, 'Indica o teu curso.');
      if (!YEARS.includes(data.ano)) fail(400, 'Seleciona o ano que frequentas.', 'ano');
      if (!['sim', 'nao'].includes(data.equipa)) fail(400, 'Diz-nos se já tens equipa.', 'equipa');
      const equipa = data.equipa === 'sim' ? field(data, 'nomeEquipa', 80, 'Escreve o nome da equipa.') : '';
      const motivacao = field(data, 'motivacao', 2000);
      if (data.consent !== true) fail(400, 'Precisamos do teu consentimento para continuar.', 'consent');
      await guard(ip);
      const added = await database().run(`INSERT OR IGNORE INTO inscricoes
        (estudante, nome, email, telefone, faculdade, curso, ano, equipa, motivacao) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      estudante, nome, email, telefone, faculdade, curso, data.ano, equipa, motivacao);
      if (!added) fail(409, 'Já existe uma inscrição com este ID.', 'estudante');
      return database().get('SELECT id FROM inscricoes WHERE estudante = ?', estudante);
    },

    registrations: () => database().all('SELECT * FROM inscricoes ORDER BY id DESC'),
    removeRegistration: (id) => database().run('DELETE FROM inscricoes WHERE id = ?', id),
    async csv() {
      const columns = ['id', 'estudante', 'nome', 'email', 'telefone', 'faculdade', 'curso', 'ano', 'equipa', 'motivacao', 'criado_em'];
      const rows = await database().all('SELECT * FROM inscricoes ORDER BY id');
      // O BOM e o ponto e vírgula fazem o Excel em português abrir bem os acentos e as colunas.
      return `﻿${[columns, ...rows.map((r) => columns.map((c) => r[c]))].map((line) => line.map(cell).join(';')).join('\r\n')}\r\n`;
    },

    async requestPartnership(data, ip) {
      const organizacao = field(data, 'organizacao', 120, 'Indica o nome da organização.');
      const nome = field(data, 'nome', 120, 'Escreve o nome do responsável.');
      const { email, telefone } = contact(data, false);
      const values = [organizacao, nome, email, telefone, webAddress(data, 'website'), field(data, 'participacao', 60), field(data, 'mensagem', 2000)];
      await guard(ip);
      await database().run(`INSERT INTO pedidos_parceria (organizacao, nome, email, telefone, website, participacao, mensagem)
        VALUES (?, ?, ?, ?, ?, ?, ?)`, ...values);
    },
    removeRequest: (id) => database().run('DELETE FROM pedidos_parceria WHERE id = ?', id),

    publicPartners: () => database().all('SELECT id, nome, tipo, logo, url FROM parceiros WHERE publicado = 1 ORDER BY id'),
    async partners() {
      const [parceiros, pedidos] = await Promise.all([
        database().all('SELECT * FROM parceiros ORDER BY id'),
        database().all('SELECT * FROM pedidos_parceria ORDER BY id DESC'),
      ]);
      return { parceiros: parceiros.map((p) => ({ ...p, publicado: Boolean(p.publicado) })), pedidos };
    },
    addPartner: async (data) =>
      database().run('INSERT INTO parceiros (nome, tipo, logo, url, publicado) VALUES (?, ?, ?, ?, ?)', ...partner(data)),
    async editPartner(id, data) {
      const done = await database().run('UPDATE parceiros SET nome = ?, tipo = ?, logo = ?, url = ?, publicado = ? WHERE id = ?', ...partner(data), id);
      if (!done) fail(404, 'O parceiro já não existe.');
    },
    removePartner: (id) => database().run('DELETE FROM parceiros WHERE id = ?', id),
  };
}
