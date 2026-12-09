// Clientes (TESTE): busca automática pelo nome no Pedido de Venda e tela para editar nome/telefone.
// O cadastro automático é feito no banco (trigger em pedidos -> tabela clientes), sem duplicar.
(function clientes() {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const st = document.createElement("style");
  st.textContent = `
  .cl-drop{position:absolute;left:0;right:0;top:100%;z-index:50;background:#fff;border:1px solid #d9d2c7;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.12);max-height:260px;overflow:auto;margin-top:2px}
  .cl-drop div{padding:9px 12px;cursor:pointer;font-size:.92rem;border-bottom:1px solid #f0ece5}
  .cl-drop div:last-child{border-bottom:0}
  .cl-drop div:hover,.cl-drop div.on{background:#f5efe6}
  .cl-drop small{color:#8a8177;margin-left:6px}
  .cl-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid #eee8de}
  .cl-row input{flex:1 1 180px;min-width:0}
  .cl-row .cl-msg{flex:1 1 100%;font-size:.8rem;margin:0}
  .cl-ok{color:#1c6b2c}.cl-err{color:#b3452f}
  #clBtn,#csBtn,#trNew{background:#e8d6bf !important;border:1px solid #d2b48c !important;color:#5a3d22 !important}
  #clBtn:hover,#csBtn:hover,#trNew:hover{background:#dcc4a5 !important}
  `;
  document.head.appendChild(st);

  // ---------- busca pelo nome no pedido ----------
  let drop = null, timer = null, seq = 0, items = [], idx = -1;
  function closeDrop() { if (drop) { drop.remove(); drop = null; } items = []; idx = -1; }
  function pick(c) {
    $("pvCliente").value = String(c.nome || "").toUpperCase();
    $("pvTelefone").value = c.telefone || "";
    closeDrop();
    $("pvCliente").dispatchEvent(new Event("change", { bubbles: true }));
  }
  function showDrop(list) {
    closeDrop();
    if (!list.length) return;
    const inp = $("pvCliente"), box = inp.parentNode;
    if (getComputedStyle(box).position === "static") box.style.position = "relative";
    items = list; drop = document.createElement("div"); drop.className = "cl-drop";
    drop.innerHTML = list.map((c, i) => '<div data-i="' + i + '">' + esc(c.nome) + (c.telefone ? "<small>" + esc(c.telefone) + "</small>" : "") + "</div>").join("");
    drop.addEventListener("mousedown", (e) => { const d = e.target.closest("div[data-i]"); if (d) { e.preventDefault(); pick(items[Number(d.dataset.i)]); } });
    box.appendChild(drop);
  }
  async function search(term) {
    const my = ++seq;
    const t = term.replace(/[%_\\,()]/g, " ").trim();
    if (t.length < 2) { closeDrop(); return; }
    const { data, error } = await supabaseClient.from("clientes").select("id, nome, telefone").ilike("nome", "%" + t + "%").order("nome").limit(8);
    if (my !== seq || error) return;
    showDrop(data || []);
  }
  document.addEventListener("input", (e) => {
    if (e.target && e.target.id === "pvCliente") { clearTimeout(timer); const v = e.target.value; timer = setTimeout(() => search(v), 200); }
  });
  document.addEventListener("keydown", (e) => {
    if (!e.target || e.target.id !== "pvCliente" || !drop) return;
    const rows = drop.querySelectorAll("div[data-i]");
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); idx = (idx + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length;
      rows.forEach((r, i) => r.classList.toggle("on", i === idx));
    } else if (e.key === "Enter" && idx >= 0) { e.preventDefault(); pick(items[idx]); }
    else if (e.key === "Escape") closeDrop();
  });
  document.addEventListener("focusout", (e) => { if (e.target && e.target.id === "pvCliente") setTimeout(closeDrop, 150); });

  // ---------- tela Clientes (editar nome / telefone) ----------
  let panel = null, listTimer = null;
  function build() {
    const lp = $("pvListPanel"), nb = $("pvNew");
    if (!lp || !nb || panel) return !!panel;
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "secondary"; btn.id = "clBtn"; btn.textContent = "👥 Clientes";
    nb.parentNode.insertBefore(btn, nb);
    panel = document.createElement("div");
    panel.className = "panel"; panel.id = "pvClientesPanel"; panel.style.display = "none";
    panel.innerHTML = '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between"><h2 style="margin:0">Clientes</h2><button type="button" class="secondary" id="clBack">Voltar à lista</button></div>' +
      '<p class="hint-text">As clientes são cadastradas automaticamente ao salvar um pedido. Digite o nome ou o telefone para buscar. Para editar os dados, abra o Cadastro / Crediário. Pedidos já feitos não são alterados.</p>' +
      '<div class="field"><label>Buscar cliente</label><input type="text" id="clSearch" placeholder="Nome ou telefone"></div>' +
      '<div id="clList"></div><div id="clFicha" style="display:none"></div>';
    lp.parentNode.appendChild(panel);
    btn.addEventListener("click", openPanel);
    $("clBack").addEventListener("click", closePanel);
    $("clSearch").addEventListener("input", () => { clearTimeout(listTimer); listTimer = setTimeout(loadList, 250); });
    return true;
  }
  function openPanel() {
    ["pvListPanel", "pvFormPanel", "pvViewPanel"].forEach((id) => { if ($(id)) $(id).style.display = "none"; });
    leaveFicha(); panel.style.display = ""; $("clSearch").value = ""; loadList(); window.scrollTo({ top: 0 });
  }
  function closePanel() {
    if (!panel) return;
    panel.style.display = "none"; $("pvListPanel").style.display = "";
  }
  async function loadList() {
    const box = $("clList"); box.innerHTML = '<p class="hint-text">Carregando...</p>';
    const t = $("clSearch").value.replace(/[%_\\,()]/g, " ").trim();
    if (t.length < 2) { box.innerHTML = ""; return; }
    let q = supabaseClient.from("clientes").select("id, nome, telefone").order("nome").limit(200);
    if (t) {
      const dig = t.replace(/\D/g, "");
      q = dig.length >= 2 ? q.or("nome.ilike.%" + t + "%,tel_digits.ilike.%" + dig + "%") : q.ilike("nome", "%" + t + "%");
    }
    const { data, error } = await q;
    if (error) { box.innerHTML = '<p class="cl-err">Erro: ' + esc(error.message) + "</p>"; return; }
    if (!data.length) { box.innerHTML = '<p style="margin:8px 0"><strong>Cliente não encontrada</strong></p><button type="button" class="primary" id="clNewBtn">Cadastrar nova cliente</button><div id="clNewBox"></div>'; $("clNewBtn").addEventListener("click", () => newClient(t)); return; }
    box.innerHTML = data.map((c) => '<div class="cl-row" data-id="' + esc(c.id) + '"><span class="cl-nome" style="flex:1 1 240px;font-weight:600">' + esc(c.nome) + '</span><span class="cl-tel" style="flex:1 1 150px;color:#6b6258">' + esc(c.telefone || "Sem telefone") + '</span><button type="button" class="primary cl-ficha">Cadastro / Crediário</button><p class="cl-msg"></p></div>').join("");
    box.querySelectorAll(".cl-save").forEach((b) => b.addEventListener("click", () => saveRow(b.closest(".cl-row"))));
    box.querySelectorAll(".cl-ficha").forEach((b) => b.addEventListener("click", () => openFicha(b.closest(".cl-row").dataset.id)));
    if (window.crBadges) window.crBadges(box);
  }
  function newClient(term) {
    const isNum = /^[\d\s()+-]+$/.test(term), box = $("clNewBox");
    box.innerHTML = '<div class="cl-row"><input type="text" id="ncNome" placeholder="Nome" style="text-transform:uppercase" value="' + esc(isNum ? "" : term.toUpperCase()) + '"><input type="text" id="ncTel" placeholder="Telefone" value="' + esc(isNum ? term : "") + '"><button type="button" class="primary" id="ncSave">Salvar nova cliente</button><p class="cl-msg" id="ncMsg"></p></div>';
    $("ncSave").addEventListener("click", async () => {
      const nome = $("ncNome").value.trim().toUpperCase(), tel = $("ncTel").value.trim(), msg = $("ncMsg");
      msg.className = "cl-msg cl-err";
      if (!nome) { msg.textContent = "Informe o nome."; return; }
      const { error } = await supabaseClient.rpc("upsert_cliente", { p_nome: nome, p_tel: tel || null });
      if (error) { msg.textContent = "Erro: " + error.message; return; }
      $("clSearch").value = nome; loadList();
    });
  }
  async function saveRow(row) {
    const msg = row.querySelector(".cl-msg"), nome = row.querySelector(".cl-nome").value.trim().toUpperCase(), tel = row.querySelector(".cl-tel").value.trim();
    msg.className = "cl-msg";
    if (!nome) { msg.className = "cl-msg cl-err"; msg.textContent = "Informe o nome."; return; }
    const { error } = await supabaseClient.from("clientes").update({ nome, telefone: tel || null, updated_at: new Date().toISOString() }).eq("id", row.dataset.id);
    if (error) {
      msg.className = "cl-msg cl-err";
      msg.textContent = /duplicate|unique/i.test(error.message) ? "Já existe outra cliente com esse telefone (ou esse nome sem telefone)." : "Erro: " + error.message;
    } else { msg.className = "cl-msg cl-ok"; msg.textContent = "Salvo."; }
  }

  // ---------- ficha individual da cliente ----------
  const dig = (s) => String(s == null ? "" : s).replace(/\D/g, "");
  const cpfFmt = (c) => dig(c).slice(0, 11).replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  const cpfOk = (c) => { c = dig(c); if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false; let s = 0; for (let i = 0; i < 9; i++) s += Number(c[i]) * (10 - i); let d = (s * 10) % 11 % 10; if (d !== Number(c[9])) return false; s = 0; for (let i = 0; i < 10; i++) s += Number(c[i]) * (11 - i); d = (s * 10) % 11 % 10; return d === Number(c[10]); };
  const moneyF = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const dateF = (d) => { if (!d) return "-"; const [y, m, dd] = String(d).slice(0, 10).split("-"); return dd + "/" + m + "/" + y; };
  const STL = { aberto: "Em aberto", confirmado: "Confirmado", cancelado: "Cancelado" };
  function toggleListUi(showFicha) {
    const hint = panel.querySelector("p.hint-text"), srch = $("clSearch").closest(".field");
    $("clList").style.display = showFicha ? "none" : ""; if (hint) hint.style.display = showFicha ? "none" : ""; if (srch) srch.style.display = showFicha ? "none" : "";
    $("clFicha").style.display = showFicha ? "" : "none";
  }
  function leaveFicha() { window.clCurrentFichaId = null; if (panel && $("clFicha")) { toggleListUi(false); $("clFicha").innerHTML = ""; } }
  async function openFicha(id) {
    const { data: c, error } = await supabaseClient.from("clientes").select("*").eq("id", id).single();
    if (error) { alert("Erro: " + error.message); return; }
    window.clCurrentFichaId = id;
    toggleListUi(true);
    $("clFicha").innerHTML = '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between"><h3 style="margin:0">Ficha da cliente</h3><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="secondary" id="fcNotas" title="Pendências e lembretes" style="display:flex;align-items:center;gap:6px"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h8M8 17h5"/></svg>Pendências<span id="fcNotasDot" style="display:none;width:9px;height:9px;border-radius:50%;background:#d9534f"></span></button><button type="button" class="secondary" id="fcBack">Voltar à lista de clientes</button></div></div>' +
      '<div class="cs-card" style="border:1px solid #e7e2da;border-radius:14px;padding:16px;margin:14px 0"><h4 style="margin:0 0 10px">Dados cadastrais</h4><div style="display:flex;flex-wrap:wrap;gap:10px"><div class="field" style="flex:2 1 220px;margin:0"><label>Nome</label><input type="text" id="fcNome" style="text-transform:uppercase"></div><div class="field" style="flex:1 1 160px;margin:0"><label>Telefone</label><input type="text" id="fcTel"></div><div class="field" style="flex:1 1 150px;margin:0"><label>Aniversário</label><input type="date" id="fcAniv"></div><div class="field" style="flex:1 1 160px;margin:0"><label>CPF</label><input type="text" id="fcCpf" placeholder="000.000.000-00" maxlength="14"></div></div><div style="margin-top:12px"><button type="button" class="primary" id="fcSave">Salvar dados</button> <span id="fcMsg" class="cl-msg"></span></div></div>' +
      '<div style="border:1px solid #e7e2da;border-radius:14px;padding:16px;margin:14px 0"><h4 style="margin:0 0 10px">Consignado aberto</h4><div id="fcCons"><span class="hint-text">Carregando...</span></div></div>' +
      '<div style="border:1px solid #b9d8f2;background:#e8f3fd;border-radius:14px;padding:16px;margin:14px 0"><h4 style="margin:0 0 10px">Crediário</h4><div id="fcCred"></div></div>' +
      '<div id="fcBolBox"></div><div style="border:1px solid #d6d6d6;background:#f2f2f2;border-radius:14px;padding:16px;margin:14px 0"><h4 style="margin:0 0 10px">Histórico de compras</h4><div id="fcHist"><span class="hint-text">Carregando...</span></div></div>';
    $("fcNome").value = c.nome || ""; $("fcTel").value = c.telefone || ""; $("fcAniv").value = c.aniversario || ""; $("fcCpf").value = cpfFmt(c.cpf);
    if (window.crRender) window.crRender($("fcCred"), { id: id, nome: c.nome, telefone: c.telefone });
    $("fcCpf").addEventListener("input", () => { $("fcCpf").value = cpfFmt($("fcCpf").value); });
    $("fcNotas").addEventListener("click", () => window.clNotasModal(id, c.nome)); window.clNotasDot(id);
    $("fcBack").addEventListener("click", () => { leaveFicha(); loadList(); });
    $("fcSave").addEventListener("click", async () => {
      const msg = $("fcMsg"), nome = $("fcNome").value.trim().toUpperCase(), tel = $("fcTel").value.trim(), cpf = $("fcCpf").value.trim();
      msg.className = "cl-msg cl-err";
      if (!nome) { msg.textContent = "Informe o nome."; return; }
      if (cpf && !cpfOk(cpf)) { msg.textContent = "CPF inválido."; return; }
      const { error: e2 } = await supabaseClient.from("clientes").update({ nome, telefone: tel || null, aniversario: $("fcAniv").value || null, cpf: cpf || null, updated_at: new Date().toISOString() }).eq("id", id);
      if (e2) { msg.textContent = /clientes_cpf_uq/.test(e2.message) ? "Este CPF já está cadastrado em outra cliente." : (/duplicate|unique/i.test(e2.message) ? "Já existe outra cliente com esse telefone (ou esse nome sem telefone)." : "Erro: " + e2.message); return; }
      msg.className = "cl-msg cl-ok"; msg.textContent = "Salvo."; loadList();
    });
    supabaseClient.rpc("consignados_abertos_cliente", { p_id: id }).then(({ data, error: e3 }) => {
      const box = $("fcCons"); if (!box) return;
      if (e3) { box.innerHTML = '<span class="cl-err">Erro: ' + esc(e3.message) + "</span>"; return; }
      if (!data.length) { box.innerHTML = '<span class="hint-text">Nenhum consignado em aberto.</span>'; return; }
      box.innerHTML = '<div class="table-wrap"><table style="min-width:0"><thead><tr><th>Nº</th><th>Saída</th><th>Peças com a cliente</th><th>Valor</th><th></th></tr></thead><tbody>' + data.map((k) => "<tr><td>#" + k.numero + "</td><td>" + dateF(k.data_saida) + "</td><td>" + k.pecas + "</td><td>" + moneyF(k.valor) + '</td><td><button type="button" class="secondary" data-cs="' + esc(k.id) + '">Abrir</button></td></tr>').join("") + "</tbody></table></div>";
      if (box.parentNode) { box.parentNode.style.background = "#fff8d6"; box.parentNode.style.borderColor = "#ecd98a"; }
      box.querySelectorAll("button[data-cs]").forEach((b) => b.addEventListener("click", () => { if (window.csOpenDetail) window.csOpenDetail(b.dataset.cs); }));
      if (data.length > 1) {
        const hr = box.querySelector("thead tr"); hr.insertBefore(document.createElement("th"), hr.firstChild);
        box.querySelectorAll("tbody tr").forEach((tr, i) => { const td = document.createElement("td"); td.innerHTML = '<input type="checkbox" class="fc-cj" data-id="' + esc(data[i].id) + '" data-num="' + data[i].numero + '" checked title="Incluir na venda conjunta">'; tr.insertBefore(td, tr.firstChild); });
        const bar = document.createElement("div"); bar.style.marginTop = "10px";
        bar.innerHTML = '<button type="button" class="primary" id="fcJoint">Gerar venda conjunta</button><span id="fcJointMsg" class="cl-err" style="margin-left:10px"></span><div class="hint-text" style="margin:6px 0 0">Marque os consignados que entram na mesma venda. Só as peças que ainda estão com a cliente são incluídas.</div>';
        box.appendChild(bar);
        $("fcJoint").addEventListener("click", async () => {
          const msg = $("fcJointMsg"); msg.textContent = "";
          const sel = [...box.querySelectorAll(".fc-cj:checked")];
          if (sel.length < 2) { msg.textContent = "Marque pelo menos 2 consignados."; return; }
          const nums = sel.map((x) => Number(x.dataset.num)).sort((a, b) => a - b);
          const ids = sel.map((x) => x.dataset.id);
          const { data: its, error: e5 } = await supabaseClient.from("consignado_itens").select("*").in("consignado_id", ids).eq("status", "consignado");
          if (e5) { msg.textContent = "Erro: " + e5.message; return; }
          if (!its.length) { msg.textContent = "Nenhuma peça com a cliente nesses consignados."; return; }
          if (typeof window.pvNewFromConsignado !== "function") { msg.textContent = "Pedido de Venda indisponível."; return; }
          panel.style.display = "none";
          await window.pvNewFromConsignado({ consignado_id: its[0].consignado_id, numero: nums.join(", "), nome: $("fcNome") ? $("fcNome").value : "", tel: $("fcTel") ? $("fcTel").value : "", items: its.map((i) => ({ consignado_item_id: i.id, produto_id: i.produto_id, nome: i.nome, ref_fabrica: i.ref_fabrica, ref_loja: i.ref_loja, cor: i.cor || "", tamanho: i.tamanho || "", quantidade: i.quantidade, preco_unit: Number(i.preco_unit) })) });
        });
      }
    });
    supabaseClient.rpc("historico_compras_cliente", { p_id: id }).then(({ data, error: e4 }) => {
      const box = $("fcHist"); if (!box) return;
      if (e4) { box.innerHTML = '<span class="cl-err">Erro: ' + esc(e4.message) + "</span>"; return; }
      if (!data.length) { box.innerHTML = '<span class="hint-text">Nenhuma compra encontrada para esta cliente.</span>'; return; }
      const ok = data.filter((p) => p.status === "confirmado"), tot = ok.reduce((s, p) => s + Number(p.total), 0), pcs = ok.reduce((s, p) => s + p.pecas, 0);
      { const bol = ok.filter((p) => /boleto/i.test(p.forma_pagamento || "")); const bb = document.getElementById("fcBolBox"); if (bb) bb.innerHTML = bol.length ? '<div style="border:1px solid #e3d6b8;background:#fbf6e8;border-radius:14px;padding:16px;margin:14px 0"><h4 style="margin:0 0 10px">Boleto</h4><div class="table-wrap"><table style="min-width:0"><thead><tr><th>Pedido</th><th>Data</th><th>Valor total</th><th></th></tr></thead><tbody>' + bol.map((p) => "<tr><td>#" + p.numero + "</td><td>" + dateF(p.data_venda) + "</td><td>" + moneyF(p.total) + '</td><td><button type="button" class="primary" data-bol="' + esc(p.numero) + '" style="padding:4px 10px;font-size:.78rem">Gerar promissória</button></td></tr>').join("") + "</tbody></table></div></div>" : ""; if (bb) bb.querySelectorAll("[data-bol]").forEach((b) => b.addEventListener("click", () => { const q = bol.find((x) => String(x.numero) === b.dataset.bol); if (q && window.clBoletoModal) window.clBoletoModal(q); })); }
      box.innerHTML = '<p style="margin:0 0 8px"><strong>' + ok.length + "</strong> compra(s) confirmada(s) · <strong>" + pcs + "</strong> peça(s) · total <strong>" + moneyF(tot) + '</strong></p><div class="table-wrap"><table style="min-width:0"><thead><tr><th>Pedido</th><th>Data</th><th>Peças</th><th>Total</th><th>Pagamento</th><th>Observação</th><th></th></tr></thead><tbody>' + ok.map((p) => "<tr><td>#" + p.numero + "</td><td>" + dateF(p.data_venda) + "</td><td>" + p.pecas + "</td><td>" + moneyF(p.total) + "</td><td>" + esc(p.forma_pagamento || "-") + "</td><td>" + (p.status === "confirmado" ? "" : '<strong style="color:#b3452f">' + esc(STL[p.status] || p.status) + "</strong> ") + esc(p.observacoes || "") + '</td><td><button type="button" class="primary" data-pv="' + esc(p.id) + '">Ver</button></td></tr>').join("") + "</tbody></table></div>";
      box.querySelectorAll("button[data-pv]").forEach((b) => b.addEventListener("click", () => { if (window.pvOpenOrder) window.pvOpenOrder(b.dataset.pv); }));
    });
    window.scrollTo({ top: 0 });
  }

  window.clOpenFicha = function (id) {
    if (!build()) return;
    window.showView("pedidos");
    openPanel();
    openFicha(id);
  };

  function boot() {
    let n = 0;
    const iv = setInterval(() => { if (build() || ++n > 40) clearInterval(iv); }, 250);
    const prev = window.showView;
    if (typeof prev === "function") {
      window.showView = function (v) { if (panel) panel.style.display = "none"; return prev.apply(this, arguments); };
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();


(function () {
  const pad2 = (n) => String(n).padStart(2, "0");
  const f2 = (x) => Number(x).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const dF = (s) => { const a = String(s).slice(0, 10).split("-"); return a[2] + "/" + a[1] + "/" + a[0]; };
  const esc2 = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const parseBR2 = (s) => { const v = parseFloat(String(s || "").replace(/\./g, "").replace(",", ".")); return isFinite(v) ? v : 0; };
  async function logoBlack() {
    try { const im = new Image(); im.src = "img/logo.png"; await im.decode(); const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext("2d"); x.drawImage(im, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height); return c.toDataURL("image/png"); } catch (e) { return ""; }
  }
  function addMonths(iso, i) {
    const a = iso.split("-").map(Number); let mo = a[1] - 1 + i; const yy = a[0] + Math.floor(mo / 12); mo = mo % 12;
    const last = new Date(yy, mo + 1, 0).getDate(); return yy + "-" + pad2(mo + 1) + "-" + pad2(Math.min(a[2], last));
  }
  function docHtml(p, cli, rows, logo) {
    const tot = Number(p.total), n = rows.length, same = rows.every((r) => Math.abs(r.v - rows[0].v) < 0.005);
    const hoje = new Date(), hj = pad2(hoje.getDate()) + "/" + pad2(hoje.getMonth() + 1) + "/" + hoje.getFullYear();
    const fill = Math.max(0, 6 - n);
    const trs = rows.map((r) => "<tr><td>" + esc2(r.num) + "</td><td>" + (r.d ? dF(r.d) : "") + "</td><td>R$ " + f2(r.v) + "</td></tr>").join("") + Array(fill).fill("<tr><td>&nbsp;</td><td></td><td></td></tr>").join("");
    return '<!doctype html><html><head><meta charset="utf-8"><style>@page{size:A4 portrait;margin:20mm 25mm}*{box-sizing:border-box}body{margin:0;font:11pt/1.4 Arial,Helvetica,sans-serif;color:#000}.hd{position:relative;text-align:center;min-height:24mm;padding-top:11mm}.hd .t{font-weight:700;font-size:11pt}.hd img{position:absolute;right:0;top:0;width:42mm}p{margin:0 0 4mm;text-align:justify}.ln{border-bottom:1px solid #000;min-height:7mm;margin-bottom:3mm;padding-top:1mm}table{width:100%;border-collapse:collapse;margin:4mm 0 6mm;font-size:10pt}th,td{border:1px solid #000;padding:1.2mm 2mm;text-align:center;height:6mm}th{font-weight:400}.sig{margin-top:22mm}</style></head><body>' +
      '<div class="hd">' + (logo ? '<img src="' + logo + '">' : "") + '<div class="t">CONTRATO DE VENDA NO BOLETO</div></div>' +
      '<p style="margin-top:4mm"><b>VENDEDOR: Hevelin Zimmermann de Aguiar</b> <b style="font-weight:400">empresa inscrita no CNPJ sob o nº 121522970001-90, com sede na Av. Salvador di Bernardi, nº 792, em São José/SC, CEP: 88101-260</b></p>' +
      '<p style="margin-top:6mm"><b>COMPRADOR:</b></p><div class="ln">' + esc2(String(cli.nome || "").toUpperCase()) + '</div><div class="ln">' + (cli.cpf ? "CPF: " + esc2(cli.cpf) + "&nbsp;&nbsp;&nbsp;&nbsp;" : "") + (cli.tel ? "Telefone: " + esc2(cli.tel) : "") + '</div><div class="ln">Endereço:</div>' +
      '<p style="margin-top:6mm"><b>Compra no valor de R$ ' + f2(tot) + " parcelado em " + n + (same ? " de R$ " + f2(rows[0].v) : " parcelas") + "</b></p>" +
      "<table><thead><tr><th>Boleto</th><th>Vencimento</th><th>Valor Unitário</th></tr></thead><tbody>" + trs + "</tbody></table>" +
      '<p><b>O comprador reconhece que possui os débitos acima e que pagará ao vendedor nas datas discriminados. Se não houver pagamento das parcelas até a data irá gerar multa de 2% e serão efetuados procedimentos de cobrança, negativação e protesto.</b></p>' +
      '<p style="margin-top:6mm;text-align:left">São José, ' + hj + '</p><div class="sig">COMPRADOR: ______________________________________</div></body></html>';
  }
  window.clBoletoModal = async function (p) {
    const old = document.getElementById("clBolModal"); if (old) old.remove();
    let pid = p.id || p.pedido_id; if (!pid) { const { data: pe } = await supabaseClient.from("pedidos").select("id").eq("numero", p.numero).maybeSingle(); pid = pe && pe.id; }
    let saved = null; if (pid) { const { data: sv } = await supabaseClient.from("pedido_boleto").select("parcelas").eq("pedido_id", pid).maybeSingle(); if (sv && Array.isArray(sv.parcelas) && sv.parcelas.length) saved = sv.parcelas; }
    { const o2 = document.getElementById("clBolModal"); if (o2) o2.remove(); }
    const gv = (id) => { const e = document.getElementById(id); return e ? e.value : ""; };
    const cli = { nome: gv("fcNome"), cpf: gv("fcCpf"), tel: gv("fcTel") };
    const dv = String(p.data_venda).slice(0, 10).split("-").map(Number); let y1 = dv[0], m1 = dv[1] + 1; if (m1 > 12) { m1 = 1; y1++; }
    const first0 = y1 + "-" + pad2(m1) + "-10";
    const ov = document.createElement("div"); ov.id = "clBolModal";
    ov.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px";
    ov.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:520px;width:100%;max-height:92vh;overflow:auto;padding:18px;border:1px solid #e8dcc8"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0;color:#6b5a3e">Promissória - Boleto #' + esc2(p.numero) + '</h3><button type="button" class="secondary" id="bmX">Fechar</button></div>' +
      '<div class="hint-text" style="margin:6px 0 10px">' + esc2(cli.nome) + " · venda de " + dF(p.data_venda) + " · total R$ " + f2(p.total) + '</div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap"><div class="field" style="flex:1 1 90px;margin:0"><label>Parcelas</label><input type="number" min="1" max="24" id="bmN" value="' + (saved ? saved.length : 1) + '"></div><div class="field" style="flex:1 1 150px;margin:0"><label>1º vencimento</label><input type="date" id="bmFirst" value="' + (saved ? saved[0].d : first0) + '"></div></div>' +
      '<div id="bmRows" style="margin-top:10px"></div><div id="bmInfo" class="hint-text" style="margin:8px 0"></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end"><span id="bmMsg" class="hint-text" style="margin:0 auto 0 0;align-self:center"></span><button type="button" class="secondary" id="bmSave">Salvar</button><button type="button" class="primary" id="bmPrint">Imprimir</button></div></div>';
    document.body.appendChild(ov);
    const q = (id) => ov.querySelector("#" + id);
    const rowsEl = () => [...ov.querySelectorAll("[data-bmr]")];
    const readRows = () => rowsEl().map((tr) => ({ num: tr.querySelector(".bn").value.trim(), d: tr.querySelector(".bd").value, v: parseBR2(tr.querySelector(".bv").value) }));
    const info = () => { const s = readRows().reduce((a, r) => a + r.v, 0), dif = Math.round((Number(p.total) - s) * 100) / 100; q("bmInfo").style.color = dif ? "#b3452f" : ""; q("bmInfo").textContent = dif ? "Soma das parcelas R$ " + f2(s) + " (diferença de R$ " + f2(dif) + " do total)." : "Soma das parcelas confere com o total."; };
    const build = (useSaved) => {
      const n = Math.max(1, Math.min(24, parseInt(q("bmN").value, 10) || 1)), first = q("bmFirst").value || first0;
      const totC = Math.round(Number(p.total) * 100), u = Math.floor(totC / n);
      let h = '<div style="display:grid;grid-template-columns:1.1fr 1.2fr 1fr;gap:6px;font-size:.75rem;color:#8a7a5c;margin-bottom:2px"><span>Nº do boleto</span><span>Vencimento</span><span>Valor (R$)</span></div>';
      for (let i = 0; i < n; i++) {
        const sv0 = useSaved && saved && saved[i]; const v = sv0 ? Math.round(sv0.v * 100) : (i === n - 1 ? totC - u * (n - 1) : u);
        h += '<div data-bmr style="display:grid;grid-template-columns:1.1fr 1.2fr 1fr;gap:6px;margin-bottom:4px"><input class="bn" type="text" value="' + esc2(sv0 ? sv0.num : String(p.numero) + pad2(i + 1)) + '"><input class="bd" type="date" value="' + (sv0 ? sv0.d : addMonths(first, i)) + '"><input class="bv" type="text" inputmode="decimal" value="' + f2(v / 100) + '"></div>';
      }
      q("bmRows").innerHTML = h; rowsEl().forEach((tr) => tr.querySelector(".bv").addEventListener("input", info)); info();
    };
    q("bmN").addEventListener("input", () => build(false)); q("bmFirst").addEventListener("change", () => build(false)); build(true);
    q("bmX").addEventListener("click", () => ov.remove());
    ov.addEventListener("click", (e) => { if (e.target === ov) ov.remove(); });
    const save = async () => { const rows = readRows(); if (!rows.length || rows.some((r) => !r.d || !(r.v > 0))) { alert("Preencha vencimento e valor de todas as parcelas."); return null; } if (!pid) { alert("Pedido não encontrado."); return null; } const { error } = await supabaseClient.rpc("pedido_boleto_salvar", { p_pedido: pid, p_parcelas: rows }); if (error) { alert("Erro ao salvar: " + error.message); return null; } q("bmMsg").textContent = "Salvo."; return rows; };
    q("bmSave").addEventListener("click", async () => { const rr = await save(); if (rr) ov.remove(); });
    q("bmPrint").addEventListener("click", async () => {
      const rows = await save(); if (!rows) return;
      const logo = await logoBlack();
      const fr = document.createElement("iframe"); fr.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
      fr.srcdoc = docHtml(p, cli, rows, logo);
      fr.onload = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { alert("Não foi possível imprimir: " + e.message); } setTimeout(() => fr.remove(), 60000); };
      document.body.appendChild(fr);
    });
  };
})();


// Anotacoes / lembretes da cliente (icone na ficha)
(function clNotas() {
  "use strict";
  const $ = (i) => document.getElementById(i);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const dF = (d) => { const a = String(d).slice(0, 10).split("-"); return a[2] + "/" + a[1] + "/" + a[0]; };
  window.clNotasDot = async function (id) {
    const r = await supabaseClient.from("cliente_notas").select("texto").eq("cliente_id", id).maybeSingle();
    const has = !!(r.data && String(r.data.texto || "").trim()); const d = $("fcNotasDot"); if (d) d.style.display = has ? "inline-block" : "none"; const nb = $("fcNotas"); if (nb) { nb.style.color = has ? "#d9534f" : ""; nb.style.borderColor = has ? "#d9534f" : ""; nb.style.fontWeight = has ? "700" : ""; } // RED1
  };
  window.clNotasModal = async function (id, nome) {
    const old = $("clNotasModal"); if (old) old.remove();
    const r = await supabaseClient.from("cliente_notas").select("texto, atualizado_em").eq("cliente_id", id).maybeSingle();
    const ov = document.createElement("div"); ov.id = "clNotasModal"; ov.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px";
    ov.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:560px;width:100%;padding:18px"><h3 style="margin:0 0 4px;color:#6b5a3e">Pendências e lembretes</h3><div class="hint-text" style="margin-bottom:8px">' + esc(nome || "") + (r.data && r.data.atualizado_em ? " · atualizado em " + dF(r.data.atualizado_em) : "") + '</div><textarea id="cnT" rows="12" style="width:100%;box-sizing:border-box;padding:10px;border:1px solid #d9d2c5;border-radius:10px;font:inherit" placeholder="Ex.: prefere tamanho M; combinar entrega; lembrar de ligar dia 10...">' + esc(r.data ? r.data.texto : "") + '</textarea><div style="margin-top:12px;display:flex;gap:8px;align-items:center;justify-content:flex-end"><span id="cnM" class="cl-msg"></span><button type="button" class="secondary" id="cnX">Fechar</button><button type="button" class="primary" id="cnS">Salvar</button></div></div>';
    document.body.appendChild(ov);
    $("cnX").addEventListener("click", () => ov.remove()); ov.addEventListener("click", (e) => { if (e.target === ov) ov.remove(); });
    $("cnS").addEventListener("click", async () => {
      const m = $("cnM"); m.className = "cl-msg";
      const w = await supabaseClient.from("cliente_notas").upsert({ cliente_id: id, texto: $("cnT").value, atualizado_em: new Date().toISOString() });
      if (w.error) { m.className = "cl-msg cl-err"; m.textContent = "Erro: " + w.error.message; return; }
      ov.remove(); window.clNotasDot(id);
    });
  };
})();
