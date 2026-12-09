// Pagamento funcionaria (TESTE): folha mensal por funcionaria + recibo. Somente o usuario principal.
(function funcionarias() {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const MESES = ["JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"];
  const PRINCIPAL = "lafayettemodas@gmail.com";
  const pad = (n) => String(n).padStart(2, "0");
  const money = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const fmt = (v) => Number(v || 0).toFixed(2).replace(".", ",");
  const dateF = (d) => { if (!d) return ""; const a = String(d).slice(0, 10).split("-"); return a[2] + "/" + a[1] + "/" + a[0]; };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const num = (s) => { s = String(s == null ? "" : s).trim(); if (!s) return 0; if (s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", "."); const v = parseFloat(s); return isFinite(v) ? v : 0; };
  const today = () => { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  const mesLabel = (comp) => { const a = String(comp).slice(0, 10).split("-"); return MESES[Number(a[1]) - 1] + "/" + a[0]; };
  let funcs = [], cur = null, folhas = [], F = null;

  async function isPrincipal() {
    try { const { data } = await supabaseClient.auth.getSession(); return !!(data && data.session && String(data.session.user.email || "").toLowerCase() === PRINCIPAL); } catch (e) { return false; }
  }

  function inject() {
    if ($("viewFuncionaria")) return true;
    const nav = document.querySelector(".admin-sidebar"), content = document.querySelector(".admin-content");
    if (!nav || !content) return false;
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "sidebar-link"; btn.dataset.view = "funcionaria"; btn.id = "btnFuncionaria"; btn.textContent = "Pagamento funcionária"; btn.style.display = "none";
    const ref = nav.querySelector('[data-view="acessos"]'); if (ref) nav.insertBefore(btn, ref); else nav.appendChild(btn);
    btn.addEventListener("click", () => window.showView("funcionaria"));
    try { VIEW_IDS.funcionaria = "viewFuncionaria"; } catch (e) { /* ignore */ }
    const view = document.createElement("div"); view.className = "admin-view"; view.id = "viewFuncionaria";
    view.innerHTML = '<div class="panel"><h2>Pagamento funcionária</h2><div id="pfBody"><span class="hint-text">Carregando...</span></div></div>';
    content.appendChild(view);
    const chk = async () => { const ok = await isPrincipal(); btn.style.display = ok ? "" : "none"; };
    chk(); try { supabaseClient.auth.onAuthStateChange(() => { chk(); }); } catch (e) { /* ignore */ }
    return true;
  }

  async function load() {
    const body = $("pfBody"); if (!body) return;
    if (!(await isPrincipal())) { body.innerHTML = '<p class="hint-text">Somente o administrador principal pode ver esta aba.</p>'; return; }
    const { data, error } = await supabaseClient.from("funcionarias").select("*").order("nome");
    if (error) { body.innerHTML = '<span class="cl-err">Erro: ' + esc(error.message) + "</span>"; return; }
    funcs = data || []; if (!cur || !funcs.find((f) => f.id === cur)) cur = funcs.length ? funcs[0].id : null;
    renderShell(); if (cur) await loadFolhas();
  }

  function renderShell() {
    const body = $("pfBody"), f = funcs.find((x) => x.id === cur), d = new Date();
    body.innerHTML =
      '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end"><div class="field" style="flex:1 1 220px;margin:0"><label>Funcionária</label><select id="pfFunc">' + (funcs.length ? funcs.map((x) => '<option value="' + x.id + '"' + (x.id === cur ? " selected" : "") + ">" + esc(x.nome) + (x.ativo ? "" : " (inativa)") + "</option>").join("") : "<option>Nenhuma cadastrada</option>") + '</select></div>' +
      '<button type="button" class="primary" id="pfNova">+ Nova funcionária</button>' + (f ? '<button type="button" class="secondary" id="pfEditF">Editar cadastro</button>' : "") + "</div>" +
      '<div id="pfFuncForm" style="display:none"></div>' +
      (f ? '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin-top:14px"><div class="field" style="flex:0 1 180px;margin:0"><label>Mês da folha</label><input type="month" id="pfMes" value="' + d.getFullYear() + "-" + pad(d.getMonth() + 1) + '"></div><button type="button" class="primary" id="pfAbrir">Abrir folha do mês</button><label style="display:flex;gap:6px;align-items:center;font-size:.85rem"><input type="checkbox" id="pfCopiar" checked> Começar copiando o mês anterior (parcelas avançam)</label></div><div id="pfHist" style="margin-top:10px"></div><div id="pfFolha" style="margin-top:12px"></div>' : '<p class="hint-text" style="margin-top:12px">Cadastre a primeira funcionária para começar.</p>');
    $("pfNova").addEventListener("click", () => funcForm(null));
    if ($("pfEditF")) $("pfEditF").addEventListener("click", () => funcForm(f));
    $("pfFunc").addEventListener("change", async (e) => { cur = e.target.value; F = null; renderShell(); await loadFolhas(); });
    if ($("pfAbrir")) $("pfAbrir").addEventListener("click", () => { const v = $("pfMes").value; if (!v) { alert("Escolha o mês."); return; } openFolha(v + "-01", $("pfCopiar").checked); });
  }

  function funcForm(f) {
    const box = $("pfFuncForm"); box.style.display = "";
    box.innerHTML = '<div style="border:1px solid #e7e2da;border-radius:12px;padding:12px;margin-top:10px"><h4 style="margin:0 0 8px">' + (f ? "Editar cadastro" : "Nova funcionária") + '</h4><div style="display:flex;flex-wrap:wrap;gap:10px"><div class="field" style="flex:2 1 200px;margin:0"><label>Nome</label><input type="text" id="pfN" value="' + esc(f ? f.nome : "") + '" style="text-transform:uppercase"></div><div class="field" style="flex:1 1 120px;margin:0"><label>Salário (piso)</label><input type="text" id="pfS" inputmode="decimal" value="' + (f ? fmt(f.salario) : "") + '"></div><div class="field" style="flex:1 1 120px;margin:0"><label>Transporte</label><input type="text" id="pfT" inputmode="decimal" value="' + (f ? fmt(f.transporte) : "") + '"></div></div><label style="display:flex;gap:6px;align-items:center;margin-top:8px;font-size:.85rem"><input type="checkbox" id="pfA"' + (!f || f.ativo ? " checked" : "") + '> Ativa</label><div style="margin-top:10px;display:flex;gap:8px"><button type="button" class="primary" id="pfFSave">Salvar</button><button type="button" class="secondary" id="pfFCancel">Cancelar</button><span id="pfFMsg" class="cl-msg"></span></div></div>';
    $("pfFCancel").addEventListener("click", () => { box.style.display = "none"; box.innerHTML = ""; });
    $("pfFSave").addEventListener("click", async () => {
      const nome = $("pfN").value.trim().toUpperCase(); if (!nome) { $("pfFMsg").textContent = "Informe o nome."; return; }
      const row = { nome: nome, salario: num($("pfS").value), transporte: num($("pfT").value), ativo: $("pfA").checked };
      const r = f ? await supabaseClient.from("funcionarias").update(row).eq("id", f.id).select().single() : await supabaseClient.from("funcionarias").insert(row).select().single();
      if (r.error) { $("pfFMsg").textContent = "Erro: " + r.error.message; return; }
      cur = r.data.id; F = null; await load();
    });
  }

  async function loadFolhas() {
    const { data, error } = await supabaseClient.from("folha_mensal").select("id, competencia, titulo, data_pagamento").eq("funcionaria_id", cur).order("competencia", { ascending: false });
    if (error) { $("pfHist").innerHTML = '<span class="cl-err">Erro: ' + esc(error.message) + "</span>"; return; }
    folhas = data || []; const h = $("pfHist"); if (!h) return;
    h.innerHTML = folhas.length ? '<span class="hint-text" style="margin-right:6px">Folhas salvas:</span>' + folhas.map((x) => '<button type="button" class="secondary" data-comp="' + String(x.competencia).slice(0, 10) + '" style="margin:2px;padding:4px 10px;font-size:.8rem">' + mesLabel(x.competencia) + "</button>").join("") : '<span class="hint-text">Nenhuma folha salva ainda.</span>';
    h.querySelectorAll("[data-comp]").forEach((b) => b.addEventListener("click", () => openFolha(b.dataset.comp, false)));
  }

  function row(tipo, descricao, detalhe, total, pagar) { return { tipo: tipo, descricao: descricao || "", detalhe: detalhe || "", total: total == null ? "" : total, pagar: pagar == null ? "" : pagar }; }

  async function openFolha(comp, copiar) {
    const f = funcs.find((x) => x.id === cur), ex = folhas.find((x) => String(x.competencia).slice(0, 10) === comp);
    const mi = Number(comp.slice(5, 7)) - 1;
    F = { existing: !!ex, comp: comp, titulo: "vendas " + MESES[mi], data: today(), itens: [] };
    if (ex) {
      F.titulo = ex.titulo || ""; F.data = ex.data_pagamento ? String(ex.data_pagamento).slice(0, 10) : "";
      const { data, error } = await supabaseClient.from("folha_itens").select("*").eq("folha_id", ex.id).order("ordem");
      if (error) { alert("Erro: " + error.message); return; }
      F.itens = (data || []).map((i) => row(i.tipo, i.descricao, i.detalhe, i.valor_total == null ? "" : fmt(i.valor_total), fmt(Math.abs(i.valor_pagar))));
    } else {
      let prev = null; const d = new Date(Number(comp.slice(0, 4)), mi - 1, 1), pc = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-01";
      if (copiar) { const pf = folhas.find((x) => String(x.competencia).slice(0, 10) === pc); if (pf) { const r = await supabaseClient.from("folha_itens").select("*").eq("folha_id", pf.id).order("ordem"); prev = r.data || []; } }
      if (prev) {
        prev.forEach((i) => {
          const desc = String(i.descricao || "");
          if (i.tipo === "provento" && /sal[aá]rio|transporte/i.test(desc)) F.itens.push(row("provento", i.descricao, i.detalhe, i.valor_total == null ? "" : fmt(i.valor_total), fmt(Math.abs(i.valor_pagar))));
          else if (i.tipo === "desconto") { const m = /PARCELA\s+(\d+)\s+DE\s+(\d+)/i.exec(String(i.detalhe || "")); if (m && Number(m[1]) < Number(m[2])) F.itens.push(row("desconto", i.descricao, String(i.detalhe).replace(m[0], "PARCELA " + (Number(m[1]) + 1) + " DE " + m[2]), "", fmt(Math.abs(i.valor_pagar)))); }
        });
      } else {
        if (f && Number(f.salario) > 0) F.itens.push(row("provento", "SALARIO FOLHA", "", fmt(f.salario), fmt(f.salario)));
        if (f && Number(f.transporte) > 0) F.itens.push(row("provento", "TRANSPORTE", "", fmt(f.transporte), fmt(f.transporte)));
      }
    }
    renderFolha();
  }

  const PRESETS = [["+ Salário", () => row("provento", "SALARIO FOLHA", "", "", "")], ["+ Transporte", () => row("provento", "TRANSPORTE", "", "", "")], ["+ Extra (vendas)", () => row("provento", "EXTRA", "vendas ", "", "")], ["+ Compra parcelada", () => row("desconto", "COMPRA ", "PARCELA 1 DE ", "", "")], ["+ Empréstimo", () => row("desconto", "EMPRESTIMO", "PARCELA 1 DE ", "", "")], ["+ Alimentação", () => row("desconto", "ALIMENTAÇÃO", "", "", "")], ["+ Vale", () => row("desconto", "VALE", "", "", "")], ["+ Adiantamento", () => row("desconto", "ADIANTAMENTO", "", "", "")], ["+ Pagamento feito", () => row("pagamento", "PAGAMENTO", "", "", "")], ["+ Outro", () => row("desconto", "", "", "", "")]];

  function totals() {
    let tot = 0, pag = 0; F.itens.forEach((i) => { tot += num(i.total); pag += (i.tipo === "provento" ? 1 : -1) * num(i.pagar); });
    return { tot: Math.round(tot * 100) / 100, pag: Math.round(pag * 100) / 100 };
  }
  function updTotals() { const t = totals(); if ($("pfTotT")) { $("pfTotT").textContent = money(t.tot); $("pfTotP").textContent = money(t.pag); $("pfTotP").style.color = t.pag < 0 ? "#b3452f" : "#1c6b2c"; } }

  function renderFolha() {
    const box = $("pfFolha"), f = funcs.find((x) => x.id === cur);
    const sel = (t) => ["provento", "desconto", "pagamento"].map((k) => '<option value="' + k + '"' + (k === t ? " selected" : "") + ">" + { provento: "Recebe", desconto: "Desconto", pagamento: "Pago" }[k] + "</option>").join("");
    box.innerHTML = '<div style="border:1px solid #e7e2da;border-radius:14px;padding:14px"><h3 style="margin:0 0 8px">' + esc(f.nome) + " · " + mesLabel(F.comp) + (F.existing ? "" : ' <span class="hint-text">(nova folha, ainda não salva)</span>') + "</h3>" +
      '<div style="display:flex;flex-wrap:wrap;gap:10px"><div class="field" style="flex:2 1 220px;margin:0"><label>Referente a</label><input type="text" id="pfTit" value="' + esc(F.titulo) + '"></div><div class="field" style="flex:0 1 160px;margin:0"><label>Data</label><input type="date" id="pfData" value="' + esc(F.data) + '"></div></div>' +
      '<div class="table-wrap" style="margin-top:10px"><table style="min-width:0"><thead><tr><th>Tipo</th><th>Pagamento</th><th>Descrição</th><th>Valor total</th><th>Valor a pagar</th><th></th></tr></thead><tbody id="pfRows">' +
      F.itens.map((i, n) => '<tr data-n="' + n + '"><td><select data-k="tipo">' + sel(i.tipo) + '</select></td><td><input type="text" data-k="descricao" value="' + esc(i.descricao) + '" style="min-width:120px"></td><td><input type="text" data-k="detalhe" value="' + esc(i.detalhe) + '" style="min-width:120px"></td><td><input type="text" inputmode="decimal" data-k="total" value="' + esc(i.total) + '" style="width:92px"></td><td><input type="text" inputmode="decimal" data-k="pagar" value="' + esc(i.pagar) + '" style="width:92px"></td><td><button type="button" class="secondary" data-del="' + n + '" title="Remover linha" style="padding:2px 8px">×</button></td></tr>').join("") +
      '</tbody><tfoot><tr><td colspan="3"><strong>Totais</strong></td><td><strong id="pfTotT"></strong></td><td><strong id="pfTotP"></strong></td><td></td></tr></tfoot></table></div>' +
      '<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px">' + PRESETS.map((p, n) => '<button type="button" class="secondary" data-add="' + n + '" style="padding:4px 10px;font-size:.78rem">' + p[0] + "</button>").join("") + "</div>" +
      '<div style="margin-top:12px;display:flex;flex-wrap:wrap;gap:8px;align-items:center"><button type="button" class="primary" id="pfSalvar">Salvar folha</button><button type="button" class="secondary" id="pfImp">Imprimir folha</button><button type="button" class="secondary" id="pfRec">Recibo</button>' + (F.existing ? '<button type="button" class="secondary" id="pfDel" style="color:#b3452f">Excluir folha</button>' : "") + '<span id="pfMsg" class="cl-msg"></span></div></div>';
    updTotals();
    const rows = $("pfRows");
    rows.addEventListener("input", (e) => { const tr = e.target.closest("tr"); if (!tr || !e.target.dataset.k) return; F.itens[Number(tr.dataset.n)][e.target.dataset.k] = e.target.value; updTotals(); });
    rows.addEventListener("change", (e) => { if (e.target.dataset.k === "tipo") { const tr = e.target.closest("tr"); F.itens[Number(tr.dataset.n)].tipo = e.target.value; updTotals(); } });
    rows.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => { F.itens.splice(Number(b.dataset.del), 1); renderFolha(); }));
    box.querySelectorAll("[data-add]").forEach((b) => b.addEventListener("click", () => { const r = PRESETS[Number(b.dataset.add)][1](); if (/sal[aá]rio/i.test(r.descricao) && f.salario > 0) { r.total = fmt(f.salario); r.pagar = fmt(f.salario); } if (/transporte/i.test(r.descricao) && f.transporte > 0) { r.total = fmt(f.transporte); r.pagar = fmt(f.transporte); } F.itens.push(r); renderFolha(); }));
    $("pfTit").addEventListener("input", (e) => { F.titulo = e.target.value; }); $("pfData").addEventListener("input", (e) => { F.data = e.target.value; });
    $("pfSalvar").addEventListener("click", saveFolha); $("pfImp").addEventListener("click", printFolha); $("pfRec").addEventListener("click", reciboModal);
    if ($("pfDel")) $("pfDel").addEventListener("click", async () => {
      if (!confirm("Excluir a folha de " + mesLabel(F.comp) + " de " + f.nome + "? Isso apaga todas as linhas dela e não pode ser desfeito.")) return;
      const ex = folhas.find((x) => String(x.competencia).slice(0, 10) === F.comp); if (!ex) return;
      const { error } = await supabaseClient.from("folha_mensal").delete().eq("id", ex.id); if (error) { alert("Erro: " + error.message); return; }
      F = null; $("pfFolha").innerHTML = ""; await loadFolhas();
    });
  }

  async function saveFolha() {
    const msg = $("pfMsg"); msg.className = "cl-msg";
    const itens = F.itens.filter((i) => i.descricao.trim() || i.detalhe.trim() || num(i.pagar) || num(i.total)).map((i) => ({ tipo: i.tipo, descricao: i.descricao.trim(), detalhe: i.detalhe.trim(), valor_total: i.total === "" ? null : num(i.total), valor_pagar: (i.tipo === "provento" ? 1 : -1) * num(i.pagar) }));
    const { error } = await supabaseClient.rpc("folha_salvar", { p_funcionaria: cur, p_competencia: F.comp, p_titulo: F.titulo, p_data: F.data || null, p_itens: itens });
    if (error) { msg.className = "cl-msg cl-err"; msg.textContent = "Erro ao salvar: " + error.message; return; }
    F.existing = true; await loadFolhas(); msg.className = "cl-msg cl-ok"; msg.textContent = "Folha salva.";
  }

  function printHtml(html) {
    const fr = document.createElement("iframe"); fr.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0"; fr.srcdoc = html;
    fr.onload = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { alert("Não foi possível imprimir: " + e.message); } setTimeout(() => fr.remove(), 60000); };
    document.body.appendChild(fr);
  }
  const CSS = '@page{size:A4 portrait;margin:15mm}*{box-sizing:border-box}body{margin:0;font:11pt/1.35 Arial,Helvetica,sans-serif;color:#000}table{width:100%;border-collapse:collapse;margin-top:6mm}th,td{border:1px solid #000;padding:1.5mm 2mm;font-size:10pt;text-align:left}th{background:#eee;text-transform:uppercase}td.v,th.v{text-align:right;white-space:nowrap}.neg{color:#a00}.hd{display:flex;justify-content:space-between;font-weight:700}';

  function printFolha() {
    const f = funcs.find((x) => x.id === cur), t = totals();
    const trs = F.itens.filter((i) => i.descricao || i.detalhe || num(i.pagar) || num(i.total)).map((i) => { const s = (i.tipo === "provento" ? 1 : -1) * num(i.pagar); return "<tr><td>" + esc(i.descricao) + "</td><td>" + esc(i.detalhe) + '</td><td class="v">' + (i.total === "" ? "" : fmt(num(i.total))) + '</td><td class="v' + (s < 0 ? " neg" : "") + '">' + (i.pagar === "" ? "" : (s < 0 ? "-" : "") + fmt(Math.abs(s))) + "</td></tr>"; }).join("");
    printHtml('<!doctype html><html><head><meta charset="utf-8"><style>' + CSS + '</style></head><body><div class="hd"><span>NOME : ' + esc(f.nome) + (F.titulo ? " / " + esc(F.titulo) : "") + "</span><span>DATA: " + dateF(F.data) + '</span></div><table><thead><tr><th>Pagamento</th><th>Descrição</th><th class="v">Valor total</th><th class="v">Valor a pagar</th></tr></thead><tbody>' + trs + '</tbody><tfoot><tr><th colspan="2">Totais</th><th class="v">' + fmt(t.tot) + '</th><th class="v">' + (t.pag < 0 ? "-" : "") + fmt(Math.abs(t.pag)) + "</th></tr></tfoot></table></body></html>");
  }

  function reciboModal() {
    const f = funcs.find((x) => x.id === cur), old = $("pfRecModal"); if (old) old.remove();
    const pg = F.itens.filter((i) => i.tipo === "pagamento" && num(i.pagar) > 0), t = totals();
    const v0 = pg.length ? num(pg[pg.length - 1].pagar) : (t.pag > 0 ? t.pag : 0);
    const ov = document.createElement("div"); ov.id = "pfRecModal"; ov.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px";
    ov.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:420px;width:100%;padding:18px"><h3 style="margin:0 0 10px;color:#6b5a3e">Recibo de pagamento</h3><div class="hint-text" style="margin-bottom:8px">' + esc(f.nome) + " · " + mesLabel(F.comp) + '</div><div style="display:flex;flex-wrap:wrap;gap:10px"><div class="field" style="flex:1 1 120px;margin:0"><label>Valor (R$)</label><input type="text" id="rcV" inputmode="decimal" value="' + fmt(v0) + '"></div><div class="field" style="flex:1 1 120px;margin:0"><label>Forma</label><select id="rcF"><option>Pix</option><option>Dinheiro</option><option>Transferência</option></select></div><div class="field" style="flex:1 1 140px;margin:0"><label>Data do pagamento</label><input type="date" id="rcD" value="' + esc(F.data || today()) + '"></div></div><div style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end"><button type="button" class="secondary" id="rcX">Fechar</button><button type="button" class="primary" id="rcP">Imprimir recibo</button></div></div>';
    document.body.appendChild(ov);
    $("rcX").addEventListener("click", () => ov.remove()); ov.addEventListener("click", (e) => { if (e.target === ov) ov.remove(); });
    $("rcP").addEventListener("click", () => {
      const v = num($("rcV").value); if (!(v > 0)) { alert("Informe o valor."); return; }
      printHtml('<!doctype html><html><head><meta charset="utf-8"><style>@page{size:A4 portrait;margin:25mm}body{font:12pt/1.6 Arial,Helvetica,sans-serif;color:#000}h1{text-align:center;font-size:15pt;margin:0 0 12mm}p{margin:0 0 4mm}.sig{margin-top:25mm}</style></head><body><h1>RECIBO DE PAGAMENTO</h1><p><b>Nome:</b> ' + esc(f.nome) + "</p><p><b>Período:</b> " + mesLabel(F.comp) + "</p><p><b>Valor:</b> R$ " + fmt(v) + "</p><p><b>Forma:</b> " + esc($("rcF").value) + "</p><p><b>Data do pagamento:</b> " + dateF($("rcD").value) + '</p><p style="margin-top:12mm">Declaro ter recebido a quantia descrita acima referente ao meu salário do período informado.</p><p class="sig">Assinatura da funcionária: ______________________________________</p></body></html>');
    });
  }

  function boot() {
    let n = 0; const iv = setInterval(() => { if (inject() || ++n > 40) clearInterval(iv); }, 250);
    const prev = window.showView;
    if (typeof prev === "function") window.showView = function (v) { const r = prev.apply(this, arguments); if (v === "funcionaria" && $("viewFuncionaria")) load(); return r; };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
