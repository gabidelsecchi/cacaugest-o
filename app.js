if (firebaseConfig.apiKey === 'COLE_AQUI') throw new Error('Falta colar a configuração do Firebase no arquivo firebase-config.js');
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

let uid = null;
let produtos = [];
let vendas = [];
let vendasProprias = [];
let vendasExt = [];
let vendedores = [];
let movs = [];
let movsProprios = [];
let retiradasExt = [];
let clientes = [];
let despesas = [];
let faturas = [];
let familia = [];
const _hoje = new Date();
let mesSel = `${_hoje.getFullYear()}-${String(_hoje.getMonth() + 1).padStart(2, '0')}`;
let taxas = { deb: 0, cred: 0 };
let editandoId = null;
let cancelarEscutas = [];

const $ = (id) => document.getElementById(id);
const moeda = (n) => (n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBR = (ms) => new Date(ms).toLocaleDateString('pt-BR');
const soma = (lista, fn) => lista.reduce((total, item) => total + fn(item), 0);
const esc = (texto) => String(texto).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const colecao = (nome) => db.collection('users').doc(uid).collection(nome);

/* ---------- Login ---------- */
$('form-login').addEventListener('submit', (e) => {
  e.preventDefault();
  auth.signInWithEmailAndPassword($('email').value, $('senha').value)
    .catch((e) => { $('erro').textContent = `Não foi possível entrar (${e.code}). Confira o e-mail e a senha.`; });
});

$('btn-criar').addEventListener('click', () => {
  auth.createUserWithEmailAndPassword($('email').value, $('senha').value)
    .catch((e) => { $('erro').textContent = `Não foi possível criar a conta (${e.code}). Use um e-mail válido e senha com 6 ou mais caracteres.`; });
});

$('btn-sair').addEventListener('click', () => auth.signOut());

auth.onAuthStateChanged(async (usuario) => {
  cancelarEscutas.forEach((parar) => parar());
  cancelarEscutas = [];
  $('login').hidden = !!usuario;
  $('app').hidden = true;
  $('app-vendedor').hidden = true;
  if (!usuario) return;
  uid = usuario.uid;
  let vinc = null;
  try { const d = await db.collection('vendedoresApp').doc(uid).get(); if (d.exists) vinc = d.data(); } catch (_) {}
  if (vinc) return iniciarVendedor(vinc);
  $('app').hidden = false;
  cancelarEscutas.push(colecao('produtos').orderBy('nome').onSnapshot((snap) => {
    produtos = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    desenhar();
  }));
  cancelarEscutas.push(colecao('vendas').orderBy('data', 'desc').onSnapshot((snap) => {
    vendasProprias = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    desenhar();
  }));
  cancelarEscutas.push(colecao('vendedores').orderBy('nome').onSnapshot((snap) => {
    vendedores = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    desenhar();
  }));
  cancelarEscutas.push(colecao('movimentos').orderBy('data', 'desc').onSnapshot((snap) => {
    movsProprios = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    desenhar();
  }));
  cancelarEscutas.push(colecao('clientes').orderBy('nome').onSnapshot((snap) => {
    clientes = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    desenhar();
  }));
  cancelarEscutas.push(colecao('despesas').orderBy('data', 'desc').onSnapshot((snap) => {
    despesas = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    desenhar();
  }));
  cancelarEscutas.push(colecao('config').doc('taxas').onSnapshot((d) => {
    taxas = d.exists ? d.data() : { deb: 0, cred: 0 };
    $('td').value = taxas.deb;
    $('tc').value = taxas.cred;
    desenhar();
  }));
  cancelarEscutas.push(db.collection('vendasVendedor').where('gestora', '==', uid).onSnapshot((snap) => {
    vendasExt = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    desenhar();
  }, () => {}));
  cancelarEscutas.push(db.collection('retiradasVendedor').where('gestora', '==', uid).onSnapshot((snap) => {
    retiradasExt = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    desenhar();
  }, () => {}));
  cancelarEscutas.push(colecao('faturas').orderBy('vencimento').onSnapshot((snap) => {
    faturas = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    desenhar();
  }));
  cancelarEscutas.push(colecao('familia').orderBy('nome').onSnapshot((snap) => {
    familia = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    desenhar();
  }));
});

/* ---------- Navegação ---------- */
document.querySelector('.menu').addEventListener('click', (e) => {
  const botao = e.target.closest('button[data-aba]');
  if (!botao) return;
  document.querySelectorAll('.menu button').forEach((b) => b.removeAttribute('aria-current'));
  botao.setAttribute('aria-current', 'page');
  ['painel', 'estoque', 'vendas', 'fiado', 'equipe', 'faturas', 'mais'].forEach((aba) => {
    $('t-' + aba).hidden = aba !== botao.dataset.aba;
  });
  $('mes-bar').hidden = ['estoque', 'fiado'].includes(botao.dataset.aba);
});

/* ---------- Estoque ---------- */
$('form-prod').addEventListener('submit', async (e) => {
  e.preventDefault();
  const dados = {
    nome: $('pn').value.trim(),
    custo: Number($('pc').value),
    preco: Number($('pp').value),
    qtd: Number($('pq').value) || 0,
    precoPromo: Number($('ppp').value) || 0,
    promoQtd: Number($('ppq').value) || 0,
    validade: $('pv').value || ''
  };
  if (editandoId) await colecao('produtos').doc(editandoId).update(dados);
  else await colecao('produtos').add(dados);
  sairEdicao();
});

$('l-prod').addEventListener('click', async (e) => {
  const botao = e.target.closest('button[data-acao]');
  if (!botao) return;
  const id = botao.dataset.id;
  if (botao.dataset.acao === 'repor') {
    const n = parseInt(prompt('Quantas unidades chegaram?'), 10);
    if (n > 0) await colecao('produtos').doc(id).update({ qtd: firebase.firestore.FieldValue.increment(n) });
  }
  if (botao.dataset.acao === 'sacola') return irParaSacola(id);
  if (botao.dataset.acao === 'editar') return editarProduto(id);
  if (botao.dataset.acao === 'excluir' && confirm('Excluir este produto?')) {
    await colecao('produtos').doc(id).delete();
  }
});

/* ---------- Vendas ---------- */
let opcoesVenda = '';
const precoDe = (p) => (promoAtiva(p) ? p.precoPromo : p.preco);

function novaLinhaVenda() {
  const l = document.createElement('div');
  l.className = 'grade v-linha';
  l.innerHTML = `
    <div><label>Produto<select class="v-prod" required>${opcoesVenda}</select></label></div>
    <div><label>Quantidade<input class="v-qtd" type="number" min="1" value="1" inputmode="numeric" required></label></div>
    <div><label>Preço unit. (R$)<input class="v-preco" type="number" step="0.01" min="0" inputmode="decimal" required></label></div>
    <div><button class="btn-sec v-rem" type="button">Remover</button></div>`;
  return l;
}
function preencherPrecoLinha(l) {
  const p = produtos.find((x) => x.id === l.querySelector('.v-prod').value);
  l.querySelector('.v-preco').value = p ? precoDe(p) : '';
}
function montarLinhasVenda() {
  $('v-itens').innerHTML = '';
  const l = novaLinhaVenda();
  $('v-itens').appendChild(l);
  preencherPrecoLinha(l);
}
function atualizarLinhasVenda() {
  document.querySelectorAll('.v-linha').forEach((l) => {
    const sel = l.querySelector('.v-prod');
    const atual = sel.value;
    sel.innerHTML = opcoesVenda;
    if (atual && [...sel.options].some((o) => o.value === atual)) sel.value = atual;
    if (!l.querySelector('.v-preco').value) preencherPrecoLinha(l);
  });
}
$('v-mais').addEventListener('click', () => {
  const l = novaLinhaVenda();
  $('v-itens').appendChild(l);
  preencherPrecoLinha(l);
});
$('v-itens').addEventListener('change', (e) => {
  if (e.target.classList.contains('v-prod')) preencherPrecoLinha(e.target.closest('.v-linha'));
});
$('v-itens').addEventListener('click', (e) => {
  if (e.target.closest('.v-rem') && document.querySelectorAll('.v-linha').length > 1) e.target.closest('.v-linha').remove();
});

$('form-venda').addEventListener('submit', async (e) => {
  e.preventDefault();
  const vid = $('vv').value || 'eu';
  const sv = vendedores.find((v) => v.id === vid);
  const vendedor = vid === 'eu' ? 'Eu' : sv.nome;
  const forma = $('vpg').value;
  const taxa = forma === 'Débito' ? taxas.deb : forma === 'Crédito' ? taxas.cred : 0;
  const cliente = $('vc').value.trim() || 'Sem nome';
  const pago = !$('vf').checked;

  const linhas = [...document.querySelectorAll('.v-linha')].map((l) => ({
    produto: produtos.find((p) => p.id === l.querySelector('.v-prod').value),
    qtd: Number(l.querySelector('.v-qtd').value),
    preco: Number(l.querySelector('.v-preco').value)
  })).filter((i) => i.produto && i.qtd > 0);
  if (!linhas.length) return alert('Cadastre um produto antes de vender.');

  const totais = {};
  linhas.forEach((i) => { totais[i.produto.id] = (totais[i.produto.id] || 0) + i.qtd; });
  const faltam = Object.entries(totais).map(([id, q]) => {
    const p = produtos.find((x) => x.id === id);
    const disp = vid === 'eu' ? p.qtd : (emPosse(vid)[id] || { qtd: 0 }).qtd;
    return q > disp ? `${p.nome} (há ${disp})` : null;
  }).filter(Boolean);
  if (faltam.length && !confirm('Estoque insuficiente de: ' + faltam.join(', ') + '. Registrar mesmo assim?')) return;

  const lote = db.batch();
  const baixa = {};
  const promoRestante = {};
  linhas.forEach(({ produto, qtd, preco: digitado }) => {
    let preco = digitado;
    let usadoPromo = 0;
    const restante = promoRestante[produto.id] ?? produto.promoQtd;
    if (promoAtiva(produto) && restante > 0 && digitado === produto.precoPromo) {
      usadoPromo = Math.min(qtd, restante);
      promoRestante[produto.id] = restante - usadoPromo;
      preco = (produto.precoPromo * usadoPromo + produto.preco * (qtd - usadoPromo)) / qtd;
    }
    lote.set(colecao('vendas').doc(), {
      produto: produto.nome, produtoId: produto.id, vendedorId: vid, vendedor,
      qtd, preco, custo: produto.custo, cliente, pago, forma, taxa, data: Date.now()
    });
    const b = (baixa[produto.id] = baixa[produto.id] || { q: 0, promo: 0 });
    b.q += qtd;
    b.promo += usadoPromo;
  });
  Object.entries(baixa).forEach(([id, b]) => {
    const campos = {};
    if (vid === 'eu') campos.qtd = inc(-b.q); // venda de vendedor sai da sacola dele, não do seu estoque
    if (b.promo) campos.promoQtd = inc(-b.promo);
    if (Object.keys(campos).length) lote.update(colecao('produtos').doc(id), campos);
    if (sv && sv.uid) lote.set(db.collection('sacolas').doc(sv.uid).collection('itens').doc(id), { qtd: inc(-b.q) }, { merge: true });
  });
  await lote.commit();
  montarLinhasVenda();
  $('vc').value = '';
  $('vf').checked = false;
});

/* ---------- Fiado ---------- */
$('l-fiado').addEventListener('click', async (e) => {
  const botao = e.target.closest('button[data-receber]');
  if (!botao) return;
  const v = vendas.find((x) => x.id === botao.dataset.receber);
  const ref = v && v.externa ? db.collection('vendasVendedor').doc(v.id) : colecao('vendas').doc(botao.dataset.receber);
  await ref.update({ pago: true });
});

/* ---------- Desenho das telas ---------- */
const vazio = (texto) => `<li class="mut">${texto}</li>`;

function desenhar() {
  montarVendas();
  const doMes = vendas.filter((v) => noMes(v.data));
  const devendo = vendas.filter((v) => !v.pago);

  // Painel
  $('mes').textContent = 'Resumo de ' + nomeMes();
  $('mes-nome').textContent = nomeMes();
  $('p-fat').textContent = moeda(soma(doMes, (v) => v.preco * v.qtd));
  $('p-luc').textContent = moeda(soma(doMes, lucroDe) - soma(despesas.filter((d) => noMes(d.data)), (d) => d.valor));
  $('p-rec').textContent = moeda(soma(devendo, (v) => v.preco * v.qtd));
  $('p-est').textContent = moeda(soma(produtos, (p) => p.custo * p.qtd));

  const baixo = produtos.filter((p) => p.qtd <= 3);
  $('p-baixo').innerHTML = baixo.length
    ? baixo.map((p) => `<li><span>${esc(p.nome)}</span><span class="low">${p.qtd} un.</span></li>`).join('')
    : vazio('Nenhum produto acabando.');

  // Estoque
  $('l-prod').innerHTML = produtos.length
    ? produtos.map((p) => `
      <li>
        <div>${esc(p.nome)}
          <div class="mut">Custo ${moeda(p.custo)} · Venda ${moeda(p.preco)} · Lucro ${moeda(p.preco - p.custo)}${promoAtiva(p) ? ` · 🏷 ${moeda(p.precoPromo)} (${p.promoQtd} un.)` : ''}${p.validade ? ' · Val. ' + dataBR(p.validade + 'T12:00') : ''}</div>
        </div>
        <div class="dir">
          <strong class="${p.qtd <= 3 ? 'low' : ''}">${p.qtd} un.</strong><br>
          <button class="btn-sec" type="button" data-acao="sacola" data-id="${p.id}">Pôr na sacola</button>
          <button class="btn-sec" type="button" data-acao="editar" data-id="${p.id}">Editar</button>
          <button class="btn-sec" type="button" data-acao="repor" data-id="${p.id}">+ Repor</button>
          <button class="btn-sec" type="button" data-acao="excluir" data-id="${p.id}">Excluir</button>
        </div>
      </li>`).join('')
    : vazio('Cadastre seu primeiro produto acima.');

  // Lista de produtos na venda (mantém a seleção atual)
  opcoesVenda = produtos.map((p) => `<option value="${p.id}">${esc(p.nome)} (${p.qtd} un.)${promoAtiva(p) ? ' 🏷 promoção' : ''}</option>`).join('');
  atualizarLinhasVenda();

  // Vendas
  $('l-vendas').innerHTML = vendas.length
    ? vendas.filter((v) => noMes(v.data)).slice(0, 100).map((v) => `
      <li>
        <div>${v.qtd}× ${esc(v.produto)}
          <div class="mut">${esc(v.cliente)} · ${dataBR(v.data)} · ${esc(v.vendedor || 'Eu')}</div>
          ${detalheLucro(v)}
        </div>
        <div class="dir">${moeda(v.preco * v.qtd)}
          <div class="${v.pago ? 'ok' : 'low'}">${v.pago ? 'Pago' : 'Fiado'}${v.forma ? ' · ' + v.forma : ''}</div>
          <button class="btn-sec" type="button" data-cancelar="${v.id}">Cancelar</button>
        </div>
      </li>`).join('')
    : vazio('Nenhuma venda ainda.');

  // Fiado agrupado por cliente
  const porCliente = {};
  devendo.forEach((v) => (porCliente[v.cliente] = porCliente[v.cliente] || []).push(v));
  const clientes = Object.keys(porCliente);
  $('l-fiado').innerHTML = clientes.length
    ? clientes.map((cliente) => `
      <li class="grupo">
        <div><strong>${esc(cliente)}</strong>
          <span class="low">${moeda(soma(porCliente[cliente], (v) => v.preco * v.qtd))}</span>
        </div>
        <ul class="lista">
          ${porCliente[cliente].map((v) => `
            <li>
              <span>${v.qtd}× ${esc(v.produto)} <span class="mut">${dataBR(v.data)}</span></span>
              <button class="btn-sec" type="button" data-receber="${v.id}">Recebido</button>
            </li>`).join('')}
        </ul>
      </li>`).join('')
    : vazio('Ninguém está te devendo.');

  desenharEquipe();
  desenharExtras();
  desenharFaturas();
  desenharComparativo();
  desenharPessoal();
}

/* ---------- Equipe ---------- */
const inc = firebase.firestore.FieldValue.increment;
const ROTULO = { levou: 'Colocou na sacola', devolveu: 'Tirou da sacola', pessoal: 'Pegou pra si', repasse: 'Repassou' };

// Quanto de cada produto uma pessoa está levando agora
function emPosse(vid) {
  const m = {};
  const mexer = (id, nome, q) => { (m[id] = m[id] || { nome, qtd: 0 }).qtd += q; };
  movs.filter((x) => x.vendedorId === vid).forEach((x) => {
    if (x.tipo === 'levou') mexer(x.produtoId, x.produto, x.qtd);
    if (x.tipo === 'devolveu' || x.tipo === 'pessoal') mexer(x.produtoId, x.produto, -x.qtd);
  });
  vendas.filter((v) => v.vendedorId === vid).forEach((v) => mexer(v.produtoId, v.produto, -v.qtd));
  return m;
}

$('form-vend').addEventListener('submit', async (e) => {
  e.preventDefault();
  await colecao('vendedores').add({ nome: $('vn').value.trim() });
  e.target.reset();
});

$('form-mov').addEventListener('submit', async (e) => {
  e.preventDefault();
  const vid = $('mv-pessoa').value;
  const tipo = $('mv-tipo').value;
  if (ehFamilia(vid) && tipo !== 'pessoal') return alert('Para você e para a família, use apenas "Pegou pra si".');

  // Junta as linhas do formulário (somando se o mesmo produto aparecer duas vezes)
  const somados = {};
  document.querySelectorAll('.mv-linha').forEach((l) => {
    const produto = produtos.find((p) => p.id === l.querySelector('.mv-prod').value);
    const qtd = Number(l.querySelector('.mv-qtd').value);
    if (!produto || !(qtd > 0)) return;
    somados[produto.id] = somados[produto.id] || { produto, qtd: 0 };
    somados[produto.id].qtd += qtd;
  });
  const lista = Object.values(somados);
  if (!lista.length) return alert('Cadastre um produto antes.');

  if (tipo === 'levou') {
    const faltam = lista.filter((i) => i.qtd > i.produto.qtd);
    if (faltam.length && !confirm('Estoque insuficiente de: ' + faltam.map((i) => `${i.produto.nome} (tem ${i.produto.qtd})`).join(', ') + '. Registrar mesmo assim?')) return;
  }

  const sv = vendedores.find((v) => v.id === vid);
  if (tipo === 'devolveu' && sv) {
    const demais = lista.filter((i) => i.qtd > (emPosse(vid)[i.produto.id] || { qtd: 0 }).qtd);
    if (demais.length) return alert('Quantidade maior do que a sacola tem: ' + demais.map((i) => i.produto.nome).join(', ') + '.');
  }
  const pessoa = nomeDe(vid);
  const lote = db.batch();
  lista.forEach(({ produto, qtd }) => {
    lote.set(colecao('movimentos').doc(), {
      tipo, vendedorId: vid, vendedor: pessoa,
      produtoId: produto.id, produto: produto.nome,
      qtd, custo: produto.custo, preco: produto.preco, data: Date.now(),
      ...(tipo === 'pessoal' ? { pago: $('mv-pago').checked } : {})
    });
    // Seu estoque muda quando sai com o vendedor, volta, ou você pega para si
    let delta = 0;
    if (tipo === 'levou') delta = -qtd;
    if (tipo === 'devolveu') delta = qtd;
    if (tipo === 'pessoal' && ehFamilia(vid)) delta = -qtd;
    if (delta) lote.update(colecao('produtos').doc(produto.id), { qtd: inc(delta) });
    if (sv && sv.uid) {
      lote.set(db.collection('sacolas').doc(sv.uid).collection('itens').doc(produto.id),
        { nome: produto.nome, preco: produto.preco, qtd: inc(tipo === 'levou' ? qtd : -qtd) }, { merge: true });
    }
  });
  await lote.commit();
  $('mv-pago').checked = false;
  montarLinhas();
});

$('form-rep').addEventListener('submit', async (e) => {
  e.preventDefault();
  const vid = $('rp-pessoa').value;
  if (!vid) return alert('Cadastre um vendedor antes.');
  await colecao('movimentos').add({
    tipo: 'repasse', vendedorId: vid,
    vendedor: vendedores.find((v) => v.id === vid).nome,
    valor: Number($('rp-valor').value), data: Date.now()
  });
  e.target.reset();
});

function preencher(id, html) {
  const el = $(id);
  const atual = el.value;
  el.innerHTML = html;
  if (atual && [...el.options].some((o) => o.value === atual)) el.value = atual;
}

function desenharEquipe() {
  const opcoes = vendedores.map((v) => `<option value="${v.id}">${esc(v.nome)}</option>`).join('');
  preencher('mv-pessoa', '<option value="eu">Eu (gestora)</option>' + familia.map((f) => `<option value="fam:${f.id}">${esc(f.nome)} (família)</option>`).join('') + opcoes);
  preencher('vv', '<option value="eu">Eu</option>' + opcoes);
  preencher('rp-pessoa', opcoes);
  preencher('ac-vend', vendedores.filter((v) => !v.uid).map((v) => `<option value="${v.id}">${esc(v.nome)}</option>`).join(''));
  opcoesProd = produtos.map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join('');
  atualizarLinhas();

  const meuConsumo = soma(movs.filter((m) => m.vendedorId === 'eu' && m.tipo === 'pessoal'), (m) => m.qtd * m.custo);
  const cartoes = vendedores.map((v) => {
    const dele = vendas.filter((x) => x.vendedorId === v.id);
    const vendido = soma(dele, (x) => x.preco * x.qtd);
    const vendidoMes = soma(dele.filter((x) => noMes(x.data)), (x) => x.preco * x.qtd);
    const recebido = soma(dele.filter((x) => x.pago), (x) => x.preco * x.qtd);
    const repassado = soma(movs.filter((m) => m.vendedorId === v.id && m.tipo === 'repasse'), (m) => m.valor);
    const pessoal = soma(movs.filter((m) => m.vendedorId === v.id && m.tipo === 'pessoal' && noMes(m.data)), (m) => m.qtd * m.custo);
    const posse = Object.values(emPosse(v.id)).filter((i) => i.qtd !== 0);
    const falta = recebido - repassado;
    return `
      <article class="card">
        <h3>${esc(v.nome)}${v.uid ? ` <small class="mut">· com acesso (${esc(v.email || '')})</small>` : ''}</h3>
        <ul class="lista">
          <li><span>Na sacola</span><span class="dir">${posse.length ? posse.map((i) => `${i.qtd}× ${esc(i.nome)}`).join(', ') : 'nada'}</span></li>
          <li><span>Vendeu no mês</span><span>${moeda(vendidoMes)}</span></li>
          <li><span>Fiado com clientes (total)</span><span>${moeda(vendido - recebido)}</span></li>
          <li><span>Já repassou a você (total)</span><span>${moeda(repassado)}</span></li>
          <li><strong>Falta repassar (total)</strong><strong class="${falta > 0.005 ? 'low' : 'ok'}">${moeda(falta)}</strong></li>
          <li><span>Pegou pra si no mês (a preço de custo)</span><span>${moeda(pessoal)}</span></li>
          <li><strong>Pegou pra si: a pagar (todos os meses)</strong><strong class="low">${moeda(soma(movs.filter((m) => m.vendedorId === v.id && m.tipo === 'pessoal' && !m.pago), (m) => m.qtd * m.custo))}</strong></li>
        </ul>
      </article>`;
  }).join('');

  $('l-equipe').innerHTML = cartoes + cartaoPessoal('Você', 'eu') + familia.map((f) => cartaoPessoal(f.nome, 'fam:' + f.id)).join('');

  $('l-movs').innerHTML = movs.length
    ? movs.filter((m) => noMes(m.data)).slice(0, 100).map((m) => `
      <li>
        <div>${esc(m.vendedor)} · ${ROTULO[m.tipo]}
          <div class="mut">${dataBR(m.data)}</div>
        </div>
        <div class="dir">${m.tipo === 'repasse' ? moeda(m.valor) : `${m.qtd}× ${esc(m.produto)}`}${m.tipo === 'pessoal' ? `<div class="${m.pago ? 'ok' : 'low'}">${moeda(m.qtd * (m.custo || 0))} · ${m.pago ? 'Pago' : 'A pagar'}</div>` : ''}</div>
      </li>`).join('')
    : vazio('Nenhum movimento ainda.');
}

/* ---------- Extras: edição, promoção, clientes, despesas, backup, relatórios ---------- */
const promoAtiva = (p) => p.precoPromo > 0 && p.promoQtd > 0;
const lucroDe = (v) => (v.preco - v.custo) * v.qtd - (v.preco * v.qtd * (v.taxa || 0)) / 100;

function editarProduto(id) {
  const p = produtos.find((x) => x.id === id);
  editandoId = id;
  $('pn').value = p.nome; $('pc').value = p.custo; $('pp').value = p.preco; $('pq').value = p.qtd;
  $('ppp').value = p.precoPromo || ''; $('ppq').value = p.promoQtd || ''; $('pv').value = p.validade || '';
  $('h-prod').textContent = 'Editando produto';
  $('btn-prod').textContent = 'Salvar alterações';
  $('btn-cancel-prod').hidden = false;
  window.scrollTo(0, 0);
}
function sairEdicao() {
  editandoId = null;
  $('form-prod').reset();
  $('h-prod').textContent = 'Novo produto';
  $('btn-prod').textContent = 'Salvar produto';
  $('btn-cancel-prod').hidden = true;
}
$('btn-cancel-prod').addEventListener('click', sairEdicao);

// Cancelar venda: devolve ao estoque (ou à "mala" do vendedor, que é calculada)
$('l-vendas').addEventListener('click', async (e) => {
  const botao = e.target.closest('button[data-cancelar]');
  if (!botao) return;
  const v = vendas.find((x) => x.id === botao.dataset.cancelar);
  if (!v || !confirm(`Cancelar a venda de ${v.qtd}× ${v.produto}? O estoque volta.`)) return;
  const lote = db.batch();
  if (v.externa) {
    lote.delete(db.collection('vendasVendedor').doc(v.id));
    lote.set(db.collection('sacolas').doc(v.vendedorUid).collection('itens').doc(v.produtoId), { qtd: inc(v.qtd) }, { merge: true });
  } else {
    lote.delete(colecao('vendas').doc(v.id));
    const sv = vendedores.find((x) => x.id === v.vendedorId);
    if (sv && sv.uid) lote.set(db.collection('sacolas').doc(sv.uid).collection('itens').doc(v.produtoId), { qtd: inc(v.qtd) }, { merge: true });
  }
  const prod = produtos.find((p) => p.id === v.produtoId) || produtos.find((p) => p.nome === v.produto);
  if (prod && (!v.vendedorId || v.vendedorId === 'eu')) lote.update(colecao('produtos').doc(prod.id), { qtd: inc(v.qtd) });
  await lote.commit();
});

$('form-cli').addEventListener('submit', async (e) => {
  e.preventDefault();
  await colecao('clientes').add({ nome: $('cn').value.trim(), telefone: $('ct').value.trim() });
  e.target.reset();
});
$('form-desp').addEventListener('submit', async (e) => {
  e.preventDefault();
  await colecao('despesas').add({ descricao: $('dd').value.trim(), categoria: $('dc').value, valor: Number($('dv').value), data: Date.now() });
  e.target.reset();
});
$('l-desp').addEventListener('click', async (e) => {
  const botao = e.target.closest('button[data-del-desp]');
  if (botao && confirm('Excluir esta despesa?')) await colecao('despesas').doc(botao.dataset.delDesp).delete();
});
$('form-taxa').addEventListener('submit', async (e) => {
  e.preventDefault();
  await colecao('config').doc('taxas').set({ deb: Number($('td').value) || 0, cred: Number($('tc').value) || 0 });
  alert('Taxas salvas.');
});

$('btn-backup').addEventListener('click', () => {
  const datar = (l) => l.map((x) => ({ ...x, data: new Date(x.data).toLocaleString('pt-BR') }));
  const abas = { Produtos: produtos, Vendas: datar(vendas).map((v) => ({ ...v, receita: v.preco * v.qtd, lucro: lucroDe(v) })), Clientes: clientes, Despesas: datar(despesas), Movimentos: datar(movs), Vendedores: vendedores, Faturas: faturas, Familia: familia };
  const livro = XLSX.utils.book_new();
  Object.entries(abas).forEach(([nome, linhas]) =>
    XLSX.utils.book_append_sheet(livro, XLSX.utils.json_to_sheet(linhas.map(({ id, ...resto }) => resto)), nome));
  XLSX.writeFile(livro, `backup-revenda-${new Date().toISOString().slice(0, 10)}.xlsx`);
});

function desenharExtras() {
  $('lista-clientes').innerHTML = clientes.map((c) => `<option value="${esc(c.nome)}">`).join('');
  $('l-cli').innerHTML = clientes.length
    ? clientes.map((c) => `<li><div>${esc(c.nome)}<div class="mut">${esc(c.telefone || 'sem telefone')}</div></div><div class="dir">${moeda(soma(vendas.filter((v) => v.cliente === c.nome), (v) => v.preco * v.qtd))}<div class="mut">em compras</div></div></li>`).join('')
    : vazio('Nenhum cliente cadastrado.');
  $('l-desp').innerHTML = despesas.length
    ? despesas.filter((d) => noMes(d.data)).slice(0, 100).map((d) => `<li><div>${esc(d.descricao)}<div class="mut">${esc(d.categoria)} · ${dataBR(d.data)}</div></div><div class="dir">${moeda(d.valor)}<br><button class="btn-sec" type="button" data-del-desp="${d.id}">Excluir</button></div></li>`).join('')
    : vazio('Nenhuma despesa registrada.');

  const limite = Date.now() + 30 * 864e5;
  const vence = produtos.filter((p) => p.validade && p.qtd > 0 && new Date(p.validade + 'T12:00').getTime() <= limite)
    .sort((a, b) => a.validade.localeCompare(b.validade));
  $('p-valid').innerHTML = vence.length
    ? vence.map((p) => `<li><span>${esc(p.nome)} (${p.qtd} un.)</span><span class="low">${dataBR(p.validade + 'T12:00')}</span></li>`).join('')
    : vazio('Nada perto de vencer.');

  const porProd = {};
  vendas.forEach((v) => {
    const r = (porProd[v.produto] = porProd[v.produto] || { qtd: 0, luc: 0, ultima: 0 });
    r.qtd += v.qtd; r.luc += lucroDe(v); r.ultima = Math.max(r.ultima, v.data);
  });
  const porProdMes = {};
  vendas.filter((v) => noMes(v.data)).forEach((v) => {
    const r = (porProdMes[v.produto] = porProdMes[v.produto] || { qtd: 0, luc: 0 });
    r.qtd += v.qtd; r.luc += lucroDe(v);
  });
  const topo = (chave, fmt) => Object.entries(porProdMes).sort((a, b) => b[1][chave] - a[1][chave]).slice(0, 5)
    .map(([n, r]) => `<li><span>${esc(n)}</span><span>${fmt(r[chave])}</span></li>`).join('') || vazio('Sem vendas ainda.');
  $('r-qtd').innerHTML = topo('qtd', (q) => q + ' un.');
  $('r-luc').innerHTML = topo('luc', moeda);

  const trinta = Date.now() - 30 * 864e5;
  const parados = produtos.filter((p) => p.qtd > 0 && (!porProd[p.nome] || porProd[p.nome].ultima < trinta));
  $('r-par').innerHTML = parados.length
    ? parados.map((p) => `<li><span>${esc(p.nome)}</span><span class="mut">${p.qtd} un.</span></li>`).join('')
    : vazio('Nenhum produto parado.');

  const compras = {}, deve = {};
  vendas.forEach((v) => {
    if (noMes(v.data)) compras[v.cliente] = (compras[v.cliente] || 0) + v.preco * v.qtd;
    if (!v.pago) deve[v.cliente] = (deve[v.cliente] || 0) + v.preco * v.qtd;
  });
  const ranking = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([n, t]) => `<li><span>${esc(n)}</span><span>${moeda(t)}</span></li>`).join('');
  $('r-cli').innerHTML = ranking(compras) || vazio('Sem vendas ainda.');
  $('r-dev').innerHTML = ranking(deve) || vazio('Ninguém está devendo.');
}

// Atalho do Estoque: abre a aba Equipe já com o produto escolhido
function irParaSacola(id) {
  document.querySelector('.menu button[data-aba="equipe"]').click();
  if (!vendedores.length) return alert('Cadastre primeiro um vendedor na aba Equipe.');
  $('mv-tipo').value = 'levou';
  $('mv-pessoa').value = vendedores[0].id;
  const linha = document.querySelector('.mv-linha');
  linha.querySelector('.mv-prod').value = id;
  linha.querySelector('.mv-qtd').focus();
}

/* ---------- Vendas feitas pelos vendedores (entram junto com as suas) ---------- */
function montarVendas() {
  const externas = vendasExt.map((v) => {
    const p = produtos.find((x) => x.id === v.produtoId);
    return { ...v, externa: true, custo: p ? p.custo : 0, taxa: v.forma === 'Débito' ? taxas.deb : v.forma === 'Crédito' ? taxas.cred : 0 };
  });
  vendas = [...vendasProprias, ...externas].sort((a, b) => b.data - a.data);
  // O que o vendedor pegou pra si no login dele entra junto com os seus movimentos
  const retiradas = retiradasExt.map((r) => {
    const p = produtos.find((x) => x.id === r.produtoId) || {};
    return { ...r, tipo: 'pessoal', externa: true, custo: p.custo || 0, preco: p.preco || 0 };
  });
  movs = [...movsProprios, ...retiradas].sort((a, b) => b.data - a.data);
}

/* ---------- Criar acesso de vendedor (gestora) ---------- */
$('form-acesso').addEventListener('submit', async (e) => {
  e.preventDefault();
  const vid = $('ac-vend').value;
  const v = vendedores.find((x) => x.id === vid);
  if (!v) return alert('Cadastre um vendedor sem acesso primeiro.');
  const email = $('ac-email').value.trim();
  const sec = firebase.initializeApp(firebaseConfig, 'sec' + Date.now());
  try {
    const cred = await sec.auth().createUserWithEmailAndPassword(email, $('ac-senha').value);
    const suid = cred.user.uid;
    const lote = db.batch();
    lote.set(db.collection('vendedoresApp').doc(suid), { gestora: uid, vendedorId: vid, nome: v.nome });
    lote.update(colecao('vendedores').doc(vid), { uid: suid, email });
    Object.entries(emPosse(vid)).forEach(([pid, i]) => {
      const p = produtos.find((x) => x.id === pid) || {};
      if (i.qtd > 0) lote.set(db.collection('sacolas').doc(suid).collection('itens').doc(pid), { nome: i.nome, preco: p.preco || 0, qtd: i.qtd });
    });
    await lote.commit();
    alert(`Acesso criado! Passe o e-mail e a senha para ${v.nome}.`);
    e.target.reset();
  } catch (erro) {
    alert('Não foi possível criar o acesso. Confira se as regras novas foram publicadas, se o e-mail é válido e ainda sem conta, e se a senha tem 6 ou mais caracteres.');
  } finally {
    await sec.auth().signOut().catch(() => {});
    await sec.delete();
  }
});

/* ---------- Área do vendedor ---------- */
let vinculo = null, sacola = [], minhasVendas = [];

function iniciarVendedor(v) {
  vinculo = v;
  $('app-vendedor').hidden = false;
  $('vs-nome').textContent = v.nome;
  cancelarEscutas.push(db.collection('sacolas').doc(uid).collection('itens').onSnapshot((s) => {
    sacola = s.docs.map((d) => ({ id: d.id, ...d.data() }));
    desenharVendedor();
  }));
  cancelarEscutas.push(db.collection('vendasVendedor').where('vendedorUid', '==', uid).onSnapshot((s) => {
    minhasVendas = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.data - a.data);
    desenharVendedor();
  }));
  cancelarEscutas.push(db.collection('retiradasVendedor').where('vendedorUid', '==', uid).onSnapshot((s) => {
    minhasRetiradas = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.data - a.data);
    desenharVendedor();
  }));
}

function desenharVendedor() {
  const com = sacola.filter((i) => i.qtd > 0);
  $('vs-sacola').innerHTML = com.length
    ? com.map((i) => `<li><span>${esc(i.nome)}</span><span><strong>${i.qtd} un.</strong> · ${moeda(i.preco)}</span></li>`).join('')
    : vazio('Sua sacola está vazia.');
  opcoesSacola = com.map((i) => `<option value="${i.id}">${esc(i.nome)} (${i.qtd})</option>`).join('');
  atualizarLinhasVs();
  atualizarLinhasVr();
  desenharRetiradas();
  $('vs-vendas').innerHTML = minhasVendas.length
    ? minhasVendas.slice(0, 30).map((v) => `
      <li>
        <div>${v.qtd}× ${esc(v.produto)}<div class="mut">${esc(v.cliente)} · ${dataBR(v.data)}</div></div>
        <div class="dir">${moeda(v.preco * v.qtd)}
          <div class="${v.pago ? 'ok' : 'low'}">${v.pago ? esc(v.forma || 'Pago') : 'Pagar depois'}</div>
          <button class="btn-sec" type="button" data-cancelar-v="${v.id}">Cancelar</button>
        </div>
      </li>`).join('')
    : vazio('Nenhuma venda ainda.');
}

$('vs-itens').addEventListener('change', (e) => {
  if (e.target.classList.contains('vs-prod')) precoLinhaVs(e.target.closest('.vs-linha'));
});
$('vs-itens').addEventListener('click', (e) => {
  if (e.target.closest('.vs-rem') && document.querySelectorAll('.vs-linha').length > 1) e.target.closest('.vs-linha').remove();
});
$('vs-mais').addEventListener('click', () => {
  const l = novaLinhaVs();
  $('vs-itens').appendChild(l);
  precoLinhaVs(l);
});
$('btn-sair-v').addEventListener('click', () => auth.signOut());

$('form-vsale').addEventListener('submit', async (e) => {
  e.preventDefault();
  const linhas = [];
  const total = {};
  document.querySelectorAll('.vs-linha').forEach((l) => {
    const item = sacola.find((i) => i.id === l.querySelector('.vs-prod').value);
    const qtd = Number(l.querySelector('.vs-qtd').value);
    if (item && qtd > 0) { linhas.push({ item, qtd }); total[item.id] = (total[item.id] || 0) + qtd; }
  });
  if (!linhas.length) return alert('Sua sacola está vazia.');
  const falta = Object.entries(total).map(([id, q]) => sacola.find((i) => i.id === id)).find((i) => total[i.id] > i.qtd);
  if (falta) return alert(`Você tem só ${falta.qtd} de ${falta.nome} na sacola.`);

  const forma = $('vs-forma').value;
  const cliente = $('vs-cli').value.trim() || 'Sem nome';
  const lote = db.batch();
  linhas.forEach(({ item, qtd }) => {
    lote.set(db.collection('vendasVendedor').doc(), {
      gestora: vinculo.gestora, vendedorUid: uid, vendedorId: vinculo.vendedorId, vendedor: vinculo.nome,
      produtoId: item.id, produto: item.nome, qtd, preco: item.preco, cliente,
      pago: forma !== 'fiado', forma: forma === 'fiado' ? '' : forma, data: Date.now()
    });
  });
  Object.entries(total).forEach(([id, q]) => lote.update(db.collection('sacolas').doc(uid).collection('itens').doc(id), { qtd: inc(-q) }));
  await lote.commit();
  montarLinhasVs();
  $('vs-cli').value = '';
});

$('vs-vendas').addEventListener('click', async (e) => {
  const botao = e.target.closest('button[data-cancelar-v]');
  if (!botao) return;
  const v = minhasVendas.find((x) => x.id === botao.dataset.cancelarV);
  if (!v || !confirm(`Cancelar a venda de ${v.qtd}× ${v.produto}? Ele volta para a sua sacola.`)) return;
  const lote = db.batch();
  lote.delete(db.collection('vendasVendedor').doc(v.id));
  lote.update(db.collection('sacolas').doc(uid).collection('itens').doc(v.produtoId), { qtd: inc(v.qtd) });
  await lote.commit();
});

/* ---------- Faturas (compras parceladas) ---------- */
const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Soma meses mantendo o dia de pagamento (em meses curtos, usa o último dia)
function somarMeses(iso, n) {
  const [a, m, d] = iso.split('-').map(Number);
  const alvo = new Date(a, m - 1 + n, 1);
  const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  alvo.setDate(Math.min(d, ultimo));
  return isoLocal(alvo);
}

$('form-fatura').addEventListener('submit', async (e) => {
  e.preventDefault();
  const n = Number($('fp').value);
  const centavos = Math.round(Number($('fv').value) * 100);
  const parte = Math.floor(centavos / n);
  const compraId = String(Date.now());
  const lote = db.batch();
  for (let i = 0; i < n; i++) {
    const valor = (i === n - 1 ? centavos - parte * (n - 1) : parte) / 100;
    lote.set(colecao('faturas').doc(), {
      compraId, descricao: $('fd').value.trim(), numero: i + 1, parcelas: n,
      valor, vencimento: somarMeses($('fdt').value, i), paga: false
    });
  }
  await lote.commit();
  e.target.reset();
  $('fp').value = 1;
});

$('l-fat').addEventListener('click', async (e) => {
  const botao = e.target.closest('button[data-fat]');
  if (!botao) return;
  const f = faturas.find((x) => x.id === botao.dataset.id);
  if (!f) return;
  if (botao.dataset.fat === 'pagar') await colecao('faturas').doc(f.id).update({ paga: !f.paga });
  if (botao.dataset.fat === 'excluir' && confirm('Excluir todas as parcelas desta compra?')) {
    const lote = db.batch();
    faturas.filter((x) => x.compraId === f.compraId).forEach((x) => lote.delete(colecao('faturas').doc(x.id)));
    await lote.commit();
  }
});

function desenharFaturas() {
  const hoje = isoLocal(new Date());
  const abertas = faturas.filter((f) => !f.paga);
  $('f-mes').textContent = moeda(soma(abertas.filter((f) => f.vencimento.slice(0, 7) === mesSel), (f) => f.valor));
  $('f-atraso').textContent = moeda(soma(abertas.filter((f) => f.vencimento < hoje), (f) => f.valor));
  const data = (iso) => new Date(iso + 'T12:00').toLocaleDateString('pt-BR');
  const doMesF = faturas.filter((f) => f.vencimento.slice(0, 7) === mesSel || (!f.paga && f.vencimento < hoje && mesSel === hoje.slice(0, 7)));
  $('l-fat').innerHTML = doMesF.length
    ? doMesF.slice().sort((a, b) => a.paga - b.paga || a.vencimento.localeCompare(b.vencimento)).map((f) => {
      const atrasada = !f.paga && f.vencimento < hoje;
      return `
      <li>
        <div>${esc(f.descricao)} <span class="mut">${f.numero}/${f.parcelas}</span>
          <div class="${atrasada ? 'low' : 'mut'}">${f.paga ? 'Paga · ' : atrasada ? 'Atrasada · ' : 'Vence '}${data(f.vencimento)}</div>
        </div>
        <div class="dir">${moeda(f.valor)}<br>
          <button class="btn-sec" type="button" data-fat="pagar" data-id="${f.id}">${f.paga ? 'Desfazer' : 'Marcar paga'}</button>
          <button class="btn-sec" type="button" data-fat="excluir" data-id="${f.id}">Excluir compra</button>
        </div>
      </li>`;
    }).join('')
    : vazio('Nenhuma fatura neste mês.');
}

/* ---------- Vários produtos no mesmo movimento ---------- */
let opcoesProd = '';

function novaLinha() {
  const l = document.createElement('div');
  l.className = 'grade mv-linha';
  l.innerHTML = `
    <div><label>Produto<select class="mv-prod" required>${opcoesDaLinha()}</select></label></div>
    <div><label>Quantidade<input class="mv-qtd" type="number" min="1" value="1" inputmode="numeric" required></label></div>
    <div><button class="btn-sec mv-rem" type="button">Remover</button></div>`;
  return l;
}
function montarLinhas() {
  $('mv-itens').innerHTML = '';
  $('mv-itens').appendChild(novaLinha());
}
function atualizarLinhas() {
  document.querySelectorAll('.mv-prod').forEach((sel) => {
    const atual = sel.value;
    sel.innerHTML = opcoesDaLinha();
    if (atual && [...sel.options].some((o) => o.value === atual)) sel.value = atual;
  });
}
$('mv-mais').addEventListener('click', () => $('mv-itens').appendChild(novaLinha()));
$('mv-itens').addEventListener('click', (e) => {
  if (!e.target.closest('.mv-rem')) return;
  if (document.querySelectorAll('.mv-linha').length > 1) e.target.closest('.mv-linha').remove();
});
montarLinhas();

/* ---------- Linhas de produtos na venda do vendedor ---------- */
let opcoesSacola = '';
function novaLinhaVs() {
  const l = document.createElement('div');
  l.className = 'grade vs-linha';
  l.innerHTML = `
    <div><label>Produto<select class="vs-prod" required>${opcoesSacola}</select></label></div>
    <div><label>Quantidade<input class="vs-qtd" type="number" min="1" value="1" inputmode="numeric" required></label></div>
    <div><label>Preço unit. (R$)<input class="vs-preco" type="number" readonly></label></div>
    <div><button class="btn-sec vs-rem" type="button">Remover</button></div>`;
  return l;
}
function precoLinhaVs(l) {
  const i = sacola.find((x) => x.id === l.querySelector('.vs-prod').value);
  l.querySelector('.vs-preco').value = i ? i.preco : '';
}
function atualizarLinhasVs() {
  document.querySelectorAll('.vs-linha').forEach((l) => {
    const sel = l.querySelector('.vs-prod');
    const atual = sel.value;
    sel.innerHTML = opcoesSacola;
    if (atual && [...sel.options].some((o) => o.value === atual)) sel.value = atual;
    precoLinhaVs(l);
  });
}
function montarLinhasVs() {
  $('vs-itens').innerHTML = '';
  const l = novaLinhaVs();
  $('vs-itens').appendChild(l);
  precoLinhaVs(l);
}
montarLinhasVenda();
montarLinhasVs();

/* ---------- Família: pega pra si a preço de custo ---------- */
const ehFamilia = (vid) => vid === 'eu' || String(vid).startsWith('fam:');
const nomeDe = (vid) => {
  if (vid === 'eu') return 'Eu';
  if (String(vid).startsWith('fam:')) return (familia.find((f) => 'fam:' + f.id === vid) || { nome: 'Família' }).nome;
  return vendedores.find((v) => v.id === vid).nome;
};

$('form-fam').addEventListener('submit', async (e) => {
  e.preventDefault();
  await colecao('familia').add({ nome: $('fn').value.trim() });
  e.target.reset();
});

function cartaoPessoal(nome, id) {
  const total = soma(movs.filter((m) => m.vendedorId === id && m.tipo === 'pessoal' && noMes(m.data)), (m) => m.qtd * m.custo);
  return `
    <article class="card">
      <h3>${esc(nome)}</h3>
      <ul class="lista"><li><span>Pegou pra si no mês (a preço de custo)</span><span>${moeda(total)}</span></li>
        <li><strong>A pagar (todos os meses)</strong><strong class="low">${moeda(soma(movs.filter((m) => m.vendedorId === id && m.tipo === 'pessoal' && !m.pago), (m) => m.qtd * m.custo))}</strong></li></ul>
    </article>`;
}

/* ---------- Lucro detalhado de cada venda ---------- */
function detalheLucro(v) {
  const bruto = v.preco * v.qtd;
  const custo = (v.custo || 0) * v.qtd;
  const taxa = (bruto * (v.taxa || 0)) / 100;
  const lucro = bruto - custo - taxa;
  const margem = bruto ? Math.round((lucro / bruto) * 100) : 0;
  return `<div class="mut">Custo ${moeda(custo)}${taxa ? ` · Taxa ${moeda(taxa)}` : ''} · <strong class="${lucro >= 0 ? 'ok' : 'low'}">Lucro ${moeda(lucro)} (${margem}%)</strong></div>`;
}

/* ---------- Seletor de mês ---------- */
function noMes(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` === mesSel;
}
function nomeMes() {
  return new Date(mesSel + '-01T12:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}
function mudarMes(n) {
  mesSel = somarMeses(mesSel + '-01', n).slice(0, 7);
  desenhar();
}
$('mes-ant').addEventListener('click', () => mudarMes(-1));
$('mes-prox').addEventListener('click', () => mudarMes(1));

/* ---------- Comparativo de todos os meses ---------- */
function desenharComparativo() {
  const meses = {};
  const chaveMes = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const pega = (k) => (meses[k] = meses[k] || { vendido: 0, desp: 0, luc: 0 });
  vendas.forEach((v) => { const m = pega(chaveMes(v.data)); m.vendido += v.preco * v.qtd; m.luc += lucroDe(v); });
  despesas.forEach((d) => { pega(chaveMes(d.data)).desp += d.valor; });
  const chaves = Object.keys(meses).sort().reverse();
  const tot = chaves.reduce((t, k) => ({ vendido: t.vendido + meses[k].vendido, desp: t.desp + meses[k].desp, luc: t.luc + meses[k].luc }), { vendido: 0, desp: 0, luc: 0 });
  const linha = (nome, m, extra, botao) => {
    const real = m.luc - m.desp;
    return `<li><div><strong>${nome}</strong>${extra}<div class="mut">Vendido ${moeda(m.vendido)} · Despesas ${moeda(m.desp)}</div></div>
      <div class="dir"><strong class="${real >= 0 ? 'ok' : 'low'}">${moeda(real)}</strong><div class="mut">lucro real</div>${botao}</div></li>`;
  };
  $('r-meses').innerHTML = chaves.length
    ? chaves.map((k) => linha(
        new Date(k + '-01T12:00').toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }),
        meses[k],
        k === mesSel ? ' <span class="mut">(exibindo)</span>' : '',
        `<button class="btn-sec" type="button" data-mes="${k}">Ver mês</button>`
      )).join('') + linha('Total geral', tot, '', '')
    : vazio('Sem dados ainda.');
}
$('r-meses').addEventListener('click', (e) => {
  const botao = e.target.closest('button[data-mes]');
  if (!botao) return;
  mesSel = botao.dataset.mes;
  desenhar();
  window.scrollTo(0, 0);
});

/* ---------- Devolver: só o que está na sacola da pessoa ---------- */
function opcoesDaLinha() {
  const vid = $('mv-pessoa').value;
  if ($('mv-tipo').value === 'devolveu' && vid && !ehFamilia(vid)) {
    const itens = Object.entries(emPosse(vid)).filter(([, i]) => i.qtd > 0);
    return itens.length
      ? itens.map(([id, i]) => `<option value="${id}">${esc(i.nome)} (${i.qtd} na sacola)</option>`).join('')
      : '<option value="">Nada na sacola</option>';
  }
  return opcoesProd;
}
$('mv-tipo').addEventListener('change', () => {
  $('mv-pago-box').hidden = $('mv-tipo').value !== 'pessoal';
  atualizarLinhas();
});
$('mv-pessoa').addEventListener('change', atualizarLinhas);

/* ---------- Pegou pra si: o que foi, quanto vale e se já pagou ---------- */
const valorDe = (m) => m.qtd * (m.custo || 0);

function desenharPessoal() {
  const doMes = movs.filter((m) => m.tipo === 'pessoal' && noMes(m.data));
  const grupos = {};
  doMes.forEach((m) => (grupos[m.vendedor] = grupos[m.vendedor] || []).push(m));
  const nomes = Object.keys(grupos);
  const emAberto = soma(movs.filter((m) => m.tipo === 'pessoal' && !m.pago), valorDe);
  $('l-pessoal').innerHTML = (nomes.length
    ? nomes.map((nome) => {
      const l = grupos[nome];
      return `
      <div style="margin:10px 0">
        <strong>${esc(nome)}</strong>
        <span class="mut">${moeda(soma(l, valorDe))} no mês · </span><span class="low">${moeda(soma(l.filter((m) => !m.pago), valorDe))} a pagar</span>
        <ul class="lista">
          ${l.map((m) => `
          <li>
            <div>${m.qtd}× ${esc(m.produto)}<div class="mut">${dataBR(m.data)}</div></div>
            <div class="dir">${moeda(valorDe(m))}
              <div class="${m.pago ? 'ok' : 'low'}">${m.pago ? 'Pago' : 'A pagar'}</div>
              <button class="btn-sec" type="button" data-pagar-pessoal="${m.id}">${m.pago ? 'Desfazer' : 'Marcar paga'}</button>
            </div>
          </li>`).join('')}
        </ul>
      </div>`;
    }).join('')
    : '<p class="mut">Nada pego neste mês.</p>')
    + `<p class="mut">Total a pagar, somando todos os meses: <strong class="low">${moeda(emAberto)}</strong></p>`;
}
$('l-pessoal').addEventListener('click', async (e) => {
  const botao = e.target.closest('button[data-pagar-pessoal]');
  if (!botao) return;
  const m = movs.find((x) => x.id === botao.dataset.pagarPessoal);
  if (m) await (m.externa ? db.collection('retiradasVendedor').doc(m.id) : colecao('movimentos').doc(m.id)).update({ pago: !m.pago });
});

/* ---------- Vendedor: peguei pra mim ---------- */
let minhasRetiradas = [];

function novaLinhaVr() {
  const l = document.createElement('div');
  l.className = 'grade vr-linha';
  l.innerHTML = `
    <div><label>Produto<select class="vr-prod" required>${opcoesSacola}</select></label></div>
    <div><label>Quantidade<input class="vr-qtd" type="number" min="1" value="1" inputmode="numeric" required></label></div>
    <div><button class="btn-sec vr-rem" type="button">Remover</button></div>`;
  return l;
}
function atualizarLinhasVr() {
  document.querySelectorAll('.vr-prod').forEach((sel) => {
    const atual = sel.value;
    sel.innerHTML = opcoesSacola;
    if (atual && [...sel.options].some((o) => o.value === atual)) sel.value = atual;
  });
}
function montarLinhasVr() {
  $('vr-itens').innerHTML = '';
  $('vr-itens').appendChild(novaLinhaVr());
}
$('vr-mais').addEventListener('click', () => $('vr-itens').appendChild(novaLinhaVr()));
$('vr-itens').addEventListener('click', (e) => {
  if (e.target.closest('.vr-rem') && document.querySelectorAll('.vr-linha').length > 1) e.target.closest('.vr-linha').remove();
});

function desenharRetiradas() {
  $('vr-lista').innerHTML = minhasRetiradas.length
    ? minhasRetiradas.slice(0, 50).map((r) => `
      <li>
        <div>${r.qtd}× ${esc(r.produto)}<div class="mut">${dataBR(r.data)}</div></div>
        <div class="dir"><div class="${r.pago ? 'ok' : 'low'}">${r.pago ? 'Pago' : 'A pagar'}</div>
          ${r.pago ? '' : `<button class="btn-sec" type="button" data-cancelar-r="${r.id}">Cancelar</button>`}
        </div>
      </li>`).join('')
    : vazio('Você ainda não pegou nada.');
}

$('form-vretira').addEventListener('submit', async (e) => {
  e.preventDefault();
  const total = {};
  document.querySelectorAll('.vr-linha').forEach((l) => {
    const item = sacola.find((i) => i.id === l.querySelector('.vr-prod').value);
    const q = Number(l.querySelector('.vr-qtd').value);
    if (item && q > 0) total[item.id] = (total[item.id] || 0) + q;
  });
  const ids = Object.keys(total);
  if (!ids.length) return alert('Sua sacola está vazia.');
  const falta = ids.map((id) => sacola.find((i) => i.id === id)).find((i) => total[i.id] > i.qtd);
  if (falta) return alert(`Você tem só ${falta.qtd} de ${falta.nome} na sacola.`);
  const lote = db.batch();
  ids.forEach((id) => {
    const item = sacola.find((i) => i.id === id);
    lote.set(db.collection('retiradasVendedor').doc(), {
      gestora: vinculo.gestora, vendedorUid: uid, vendedorId: vinculo.vendedorId, vendedor: vinculo.nome,
      produtoId: id, produto: item.nome, qtd: total[id], pago: false, data: Date.now()
    });
    lote.update(db.collection('sacolas').doc(uid).collection('itens').doc(id), { qtd: inc(-total[id]) });
  });
  await lote.commit();
  montarLinhasVr();
});

$('vr-lista').addEventListener('click', async (e) => {
  const botao = e.target.closest('button[data-cancelar-r]');
  if (!botao) return;
  const r = minhasRetiradas.find((x) => x.id === botao.dataset.cancelarR);
  if (!r || !confirm(`Cancelar: ${r.qtd}× ${r.produto}? Ele volta para a sua sacola.`)) return;
  const lote = db.batch();
  lote.delete(db.collection('retiradasVendedor').doc(r.id));
  lote.update(db.collection('sacolas').doc(uid).collection('itens').doc(r.produtoId), { qtd: inc(r.qtd) });
  await lote.commit();
});
montarLinhasVr();
