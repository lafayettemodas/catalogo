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
  const r2 = (v) => Math.round(v * 100) / 100;
  const today = () => { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  const mesLabel = (comp) => { const a = String(comp).slice(0, 10).split("-"); return MESES[Number(a[1]) - 1] + "/" + a[0]; };
  const mesCurto = (comp) => { const a = String(comp).slice(0, 10).split("-"); const m = MESES[Number(a[1]) - 1]; return m.charAt(0) + m.slice(1).toLowerCase() + " / " + a[0]; };
  let funcs = [], cur = null, folhas = [], F = null;

  const STYLE = ".pf-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end}" +
    ".pf-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:12px 0}" +
    ".pf-card{border-radius:12px;padding:10px 14px;border:1px solid #e7e2da;background:#faf8f4}.pf-card small{display:block;color:#7a7266;font-size:.75rem}.pf-card b{font-size:1.25rem}" +
    ".pf-card.g{background:#e9f5ec;border-color:#c9e5cf}.pf-card.g b{color:#1c6b2c}.pf-card.r{background:#fbece8;border-color:#f0cfc7}.pf-card.r b{color:#b3452f}.pf-card.b{background:#e9eff9;border-color:#cdd9ee}.pf-card.b b{color:#2c4a7a}.pf-card.s b{font-size:1.45rem}" +
    ".pf-sec{border:1px solid #e7e2da;border-radius:12px;margin-top:12px;overflow:hidden;background:#fff}.pf-sec h4{margin:0;padding:9px 14px;font-size:.92rem;display:flex;justify-content:space-between}" +
    ".pf-sec.g h4{background:#e9f5ec;color:#1c6b2c}.pf-sec.r h4{background:#fbece8;color:#b3452f}.pf-sec.b h4{background:#e9eff9;color:#2c4a7a}" +
    ".pf-line{display:grid;gap:8px;padding:7px 14px;border-top:1px solid #f0ece4;align-items:center}.pf-line.l4{grid-template-columns:1.2fr 1.5fr 110px 110px 30px}.pf-line.l3{grid-template-columns:1.2fr 1.5fr 120px 30px}" +
    ".pf-line input{width:100%;min-width:0;box-sizing:border-box}.pf-line .pf-x{padding:2px 8px}.pf-head{font-size:.72rem;color:#8a8275;text-transform:uppercase;background:#faf8f4}" +
    ".pf-add{padding:8px 14px;border-top:1px solid #f0ece4;display:flex;flex-wrap:wrap;gap:6px;align-items:center}.pf-add button{padding:4px 10px;font-size:.78rem}.pf-empty{padding:10px 14px;color:#8a8275;font-size:.85rem}" +
    ".pf-list{width:100%;border-collapse:collapse;margin-top:10px}.pf-list th{font-size:.72rem;color:#8a8275;text-transform:uppercase;text-align:right;padding:6px 10px;border-bottom:1px solid #e7e2da}.pf-list th:first-child,.pf-list th:nth-child(2),.pf-list td:nth-child(2){text-align:left}" +
    ".pf-list td{padding:10px;border-bottom:1px solid #f0ece4;text-align:right;white-space:nowrap}.pf-list td:first-child{text-align:left;font-weight:600}.pf-list tbody tr{cursor:pointer}.pf-list tbody tr:hover{background:#faf6ee}" +
    ".pf-pos{color:#1c6b2c;font-weight:700}.pf-neg{color:#b3452f;font-weight:700}.pf-total{position:sticky;bottom:0;background:#fff;border-top:2px solid #e7e2da;padding:10px 0;margin-top:12px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}" +
    "@media(max-width:700px){.pf-line.l4,.pf-line.l3{grid-template-columns:1fr 1fr}.pf-line .pf-x{justify-self:end}.pf-head{display:none}.pf-list td:nth-child(5),.pf-list th:nth-child(5){display:none}}";

  async function isPrincipal() {
    try { const { data } = await supabaseClient.auth.getSession(); return !!(data && data.session && String(data.session.user.email || "").toLowerCase() === PRINCIPAL); } catch (e) { return false; }
  }

  function inject() {
    if ($("viewFuncionaria")) return true;
    const nav = document.querySelector(".admin-sidebar"), content = document.querySelector(".admin-content");
    if (!nav || !content) return false;
    if (!$("pfStyle")) { const st = document.createElement("style"); st.id = "pfStyle"; st.textContent = STYLE; document.head.appendChild(st); }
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
    F = null; renderShell(); if (cur) await loadFolhas();
  }

  function renderShell() {
    const body = $("pfBody"), f = funcs.find((x) => x.id === cur), d = new Date();
    body.innerHTML =
      '<div class="pf-bar"><div class="field" style="flex:1 1 220px;margin:0"><label>Funcionária</label><select id="pfFunc">' + (funcs.length ? funcs.map((x) => '<option value="' + x.id + '"' + (x.id === cur ? " selected" : "") + ">" + esc(x.nome) + (x.ativo ? "" : " (inativa)") + "</option>").join("") : "<option>Nenhuma cadastrada</option>") + '</select></div>' +
      '<button type="button" class="secondary" id="pfNova">+ Nova funcionária</button>' + (f ? '<button type="button" class="secondary" id="pfEditF">Editar cadastro</button>' : "") + "</div>" +
      '<div id="pfFuncForm" style="display:none"></div>' +
      (f ? '<div id="pfListWrap"><div class="pf-bar" style="margin-top:16px"><div class="field" style="flex:0 1 170px;margin:0"><label>Mês do pagamento</label><input type="month" id="pfMes" value="' + d.getFullYear() + "-" + pad(d.getMonth() + 1) + '"></div><button type="button" class="primary" id="pfAbrir">Abrir / criar folha</button><label style="display:flex;gap:6px;align-items:center;font-size:.82rem;color:#7a7266"><input type="checkbox" id="pfCopiar" checked> copiar mês anterior (parcelas avançam)</label><button type="button" class="secondary" id="pfNotas" title="Pendências e lembretes" style="display:flex;align-items:center;gap:6px;margin-left:auto"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h8M8 17h5"/></svg>Pendências<span id="pfNotasDot" style="display:none;width:9px;height:9px;border-radius:50%;background:#d9534f"></span></button></div><div id="pfHist"></div></div><div id="pfFolha" style="display:none"></div>' : '<p class="hint-text" style="margin-top:12px">Cadastre a primeira funcionária para começar.</p>');
    $("pfNova").addEventListener("click", () => funcForm(null));
    if ($("pfNotas")) { $("pfNotas").addEventListener("click", notasModal); notasDot(); }
    if ($("pfEditF")) $("pfEditF").addEventListener("click", () => funcForm(f));
    $("pfFunc").addEventListener("change", async (e) => { cur = e.target.value; F = null; renderShell(); await loadFolhas(); });
    if ($("pfAbrir")) $("pfAbrir").addEventListener("click", () => { const v = $("pfMes").value; if (!v) { alert("Escolha o mês."); return; } const y = Number(v.slice(0, 4)), mo = Number(v.slice(5, 7)), pv = new Date(y, mo - 2, 1); openFolha(pv.getFullYear() + "-" + pad(pv.getMonth() + 1) + "-01", $("pfCopiar").checked); });
  }

  async function notasDot() {
    const d = $("pfNotasDot"); if (!d || !cur) return;
    const r = await supabaseClient.from("funcionaria_notas").select("texto").eq("funcionaria_id", cur).maybeSingle();
    const has = !!(r.data && String(r.data.texto || "").trim()); const dd = $("pfNotasDot"); if (dd) dd.style.display = has ? "inline-block" : "none"; const nb = $("pfNotas"); if (nb) { nb.style.color = has ? "#d9534f" : ""; nb.style.borderColor = has ? "#d9534f" : ""; nb.style.fontWeight = has ? "700" : ""; } // RED1
  }

  async function notasModal() {
    const f = funcs.find((x) => x.id === cur); if (!f) return;
    const old = $("pfNotasModal"); if (old) old.remove();
    const r = await supabaseClient.from("funcionaria_notas").select("texto, atualizado_em").eq("funcionaria_id", cur).maybeSingle();
    const ov = document.createElement("div"); ov.id = "pfNotasModal"; ov.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px";
    ov.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:560px;width:100%;padding:18px"><h3 style="margin:0 0 4px;color:#6b5a3e">Pendências e lembretes</h3><div class="hint-text" style="margin-bottom:8px">' + esc(f.nome) + (r.data && r.data.atualizado_em ? " · atualizado em " + dateF(r.data.atualizado_em) : "") + '</div><textarea id="ntT" rows="12" style="width:100%;box-sizing:border-box;padding:10px;border:1px solid #d9d2c5;border-radius:10px;font:inherit" placeholder="Ex.: descontar adiantamento em março; combinar férias; cobrar compra 7701...">' + esc(r.data ? r.data.texto : "") + '</textarea><div style="margin-top:12px;display:flex;gap:8px;align-items:center;justify-content:flex-end"><span id="ntM" class="cl-msg"></span><button type="button" class="secondary" id="ntX">Fechar</button><button type="button" class="primary" id="ntS">Salvar</button></div></div>';
    document.body.appendChild(ov);
    $("ntX").addEventListener("click", () => ov.remove()); ov.addEventListener("click", (e) => { if (e.target === ov) ov.remove(); });
    $("ntS").addEventListener("click", async () => {
      const m = $("ntM"); m.className = "cl-msg";
      const w = await supabaseClient.from("funcionaria_notas").upsert({ funcionaria_id: cur, texto: $("ntT").value, atualizado_em: new Date().toISOString() });
      if (w.error) { m.className = "cl-msg cl-err"; m.textContent = "Erro: " + w.error.message; return; }
      ov.remove(); notasDot();
    });
  }

  function askSenha(texto) {
    return new Promise((resolve) => {
      const old = $("pfSenhaModal"); if (old) old.remove();
      const ov = document.createElement("div"); ov.id = "pfSenhaModal"; ov.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:10000;display:flex;align-items:center;justify-content:center;padding:12px";
      ov.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:340px;width:100%;padding:18px"><h3 style="margin:0 0 6px;color:#6b5a3e">Senha necessária</h3><div class="hint-text" style="margin-bottom:8px">' + esc(texto) + '</div><input type="password" id="sgP" autocomplete="off" style="width:100%;box-sizing:border-box;padding:8px"><div id="sgM" class="cl-msg cl-err" style="margin-top:6px"></div><div style="margin-top:10px;display:flex;gap:8px;justify-content:flex-end"><button type="button" class="secondary" id="sgX">Cancelar</button><button type="button" class="primary" id="sgOk">Confirmar</button></div></div>';
      document.body.appendChild(ov);
      const fim = (v) => { ov.remove(); resolve(v); };
      const go = async () => {
        const r = await supabaseClient.rpc("folha_senha_ok", { p_senha: $("sgP").value });
        if (r.error) { $("sgM").textContent = "Erro: " + r.error.message; return; }
        if (r.data === true) fim(true); else { $("sgM").textContent = "Senha incorreta."; $("sgP").value = ""; $("sgP").focus(); }
      };
      $("sgX").addEventListener("click", () => fim(false)); $("sgOk").addEventListener("click", go);
      $("sgP").addEventListener("keydown", (e) => { if (e.key === "Enter") go(); else if (e.key === "Escape") fim(false); });
      $("sgP").focus();
    });
  }

  function funcForm(f) {
    const box = $("pfFuncForm"); box.style.display = "";
    box.innerHTML = '<div style="border:1px solid #e7e2da;border-radius:12px;padding:12px;margin-top:10px"><h4 style="margin:0 0 8px">' + (f ? "Editar cadastro" : "Nova funcionária") + '</h4><div style="display:flex;flex-wrap:wrap;gap:10px"><div class="field" style="flex:2 1 200px;margin:0"><label>Nome</label><input type="text" id="pfN" value="' + esc(f ? f.nome : "") + '" style="text-transform:uppercase"></div><div class="field" style="flex:1 1 150px;margin:0"><label>CPF</label><input type="text" id="pfC" inputmode="numeric" maxlength="14" placeholder="000.000.000-00" value="' + esc(f ? f.cpf || "" : "") + '"></div><div class="field" style="flex:1 1 120px;margin:0"><label>Salário (piso)</label><input type="text" id="pfS" inputmode="decimal" value="' + (f ? fmt(f.salario) : "") + '"></div><div class="field" style="flex:1 1 120px;margin:0"><label>Transporte</label><input type="text" id="pfT" inputmode="decimal" value="' + (f ? fmt(f.transporte) : "") + '"></div></div><label style="display:flex;gap:6px;align-items:center;margin-top:8px;font-size:.85rem"><input type="checkbox" id="pfA"' + (!f || f.ativo ? " checked" : "") + '> Ativa</label><div style="margin-top:10px;display:flex;gap:8px"><button type="button" class="primary" id="pfFSave">Salvar</button><button type="button" class="secondary" id="pfFCancel">Cancelar</button><span id="pfFMsg" class="cl-msg"></span></div></div>';
    $("pfFCancel").addEventListener("click", () => { box.style.display = "none"; box.innerHTML = ""; });
    $("pfC").addEventListener("input", (e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 11); e.target.value = d.length > 9 ? d.slice(0, 3) + "." + d.slice(3, 6) + "." + d.slice(6, 9) + "-" + d.slice(9) : d.length > 6 ? d.slice(0, 3) + "." + d.slice(3, 6) + "." + d.slice(6) : d.length > 3 ? d.slice(0, 3) + "." + d.slice(3) : d; });
    $("pfFSave").addEventListener("click", async () => {
      const nome = $("pfN").value.trim().toUpperCase(); if (!nome) { $("pfFMsg").textContent = "Informe o nome."; return; }
      const row = { nome: nome, cpf: ($("pfC").value || "").trim() || null, salario: num($("pfS").value), transporte: num($("pfT").value), ativo: $("pfA").checked };
      const r = f ? await supabaseClient.from("funcionarias").update(row).eq("id", f.id).select().single() : await supabaseClient.from("funcionarias").insert(row).select().single();
      if (r.error) { $("pfFMsg").textContent = "Erro: " + r.error.message; return; }
      cur = r.data.id; F = null; await load();
    });
  }

  // Lista de meses: tabela simples com Recebe / Descontos / Pagos / Saldo
  async function loadFolhas() {
    const { data, error } = await supabaseClient.from("folha_mensal").select("id, competencia, titulo, data_pagamento, assinado").eq("funcionaria_id", cur).order("competencia", { ascending: false });
    if (error) { $("pfHist").innerHTML = '<span class="cl-err">Erro: ' + esc(error.message) + "</span>"; return; }
    folhas = data || []; const h = $("pfHist"); if (!h) return;
    if (!folhas.length) { h.innerHTML = '<p class="hint-text" style="margin-top:12px">Nenhuma folha salva ainda.</p>'; return; }
    const ids = folhas.map((x) => x.id), sums = {};
    const it = await supabaseClient.from("folha_itens").select("folha_id, tipo, valor_pagar").in("folha_id", ids);
    (it.data || []).forEach((i) => { const s = sums[i.folha_id] || (sums[i.folha_id] = { rec: 0, des: 0, pag: 0 }); const v = Math.abs(Number(i.valor_pagar || 0)); if (i.tipo === "provento") s.rec += v; else if (i.tipo === "desconto") s.des += v; else s.pag += v; });
    h.innerHTML = '<table class="pf-list"><thead><tr><th>Vendas de</th><th>Pago em</th><th style="text-align:center">Assinado</th><th>Recebe</th><th>Descontos</th><th>Pagos</th><th>Saldo</th></tr></thead><tbody>' + folhas.map((x) => {
      const s = sums[x.id] || { rec: 0, des: 0, pag: 0 }, sd = r2(s.rec - s.des - s.pag);
      return '<tr data-comp="' + String(x.competencia).slice(0, 10) + '"><td>' + mesCurto(x.competencia) + "</td><td>" + (x.data_pagamento ? dateF(x.data_pagamento) : "—") + '</td><td style="text-align:center"><button type="button" data-sig="' + x.id + '" title="' + (x.assinado ? "Assinado pela funcionária (clique para desmarcar)" : "Marcar como acertado e assinado") + '" style="border:0;background:none;cursor:pointer;padding:2px;line-height:0;color:' + (x.assinado ? "#1c8a3a" : "#cfc9bd") + '"><svg width="26" height="26" viewBox="0 0 24 24" fill="' + (x.assinado ? "#dff3e4" : "none") + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M7.5 12.5l3 3 6-6.5"/></svg></button></td><td>' + money(s.rec) + "</td><td>" + money(s.des) + "</td><td>" + money(s.pag) + '</td><td class="' + (sd < 0 ? "pf-neg" : "pf-pos") + '">' + money(sd) + "</td></tr>";
    }).join("") + "</tbody></table>";
    h.querySelectorAll("[data-sig]").forEach((bt) => bt.addEventListener("click", async (e) => {
      e.stopPropagation(); const fo = folhas.find((x) => x.id === bt.dataset.sig); if (!fo) return;
      const novo = !fo.assinado;
      if (!confirm(novo ? "Confirmar que a folha de " + mesLabel(fo.competencia) + " foi acertada e assinada pela funcionária?" : "Desmarcar a assinatura da folha de " + mesLabel(fo.competencia) + "?")) return;
      const w = await supabaseClient.from("folha_mensal").update({ assinado: novo, assinado_em: novo ? new Date().toISOString() : null }).eq("id", fo.id);
      if (w.error) { alert("Erro: " + w.error.message); return; }
      await loadFolhas();
    }));
    h.querySelectorAll("[data-comp]").forEach((tr) => tr.addEventListener("click", () => openFolha(tr.dataset.comp, false)));
  }

  function row(tipo, descricao, detalhe, total, pagar) { return { tipo: tipo, descricao: descricao || "", detalhe: detalhe || "", total: total == null ? "" : total, pagar: pagar == null ? "" : pagar }; }

  async function openFolha(comp, copiar) {
    const f = funcs.find((x) => x.id === cur), ex = folhas.find((x) => String(x.competencia).slice(0, 10) === comp);
    const mi = Number(comp.slice(5, 7)) - 1;
    F = { existing: !!ex, comp: comp, titulo: "vendas " + MESES[mi], data: (() => { const nd = new Date(Number(comp.slice(0, 4)), mi + 1, 5); return nd.getFullYear() + "-" + pad(nd.getMonth() + 1) + "-05"; })(), itens: [] };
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
          else if (i.tipo === "desconto") { const m = /PARCELA\s+(\d+)\s+DE\s+(\d+)/i.exec(String(i.detalhe || "")); if (m && Number(m[1]) < Number(m[2])) F.itens.push(row("desconto", i.descricao, String(i.detalhe).replace(m[0], "PARCELA " + (Number(m[1]) + 1) + " DE " + m[2]), i.valor_total == null ? "" : fmt(i.valor_total), fmt(Math.abs(i.valor_pagar)))); }
        });
      } else {
        if (f && Number(f.salario) > 0) F.itens.push(row("provento", "SALARIO FOLHA", "", fmt(f.salario), fmt(f.salario)));
        if (f && Number(f.transporte) > 0) F.itens.push(row("provento", "TRANSPORTE", "", fmt(f.transporte), fmt(f.transporte)));
      }
    }
    renderFolha();
  }

  // Atalhos por secao
  const PRESETS = {
    provento: [["Salário", () => row("provento", "SALARIO FOLHA", "", "", "")], ["Transporte", () => row("provento", "TRANSPORTE", "", "", "")], ["Extra (vendas)", () => row("provento", "EXTRA", "vendas ", "", "")], ["Outro", () => row("provento", "", "", "", "")]],
    desconto: [["Vale", () => row("desconto", "VALE", "", "", "")], ["Adiantamento", () => row("desconto", "ADIANTAMENTO", "", "", "")], ["Antecipação de salário", () => row("desconto", "AD. ", "antecipação de salário", "", "")], ["Compra parcelada", () => null, "COMPRA "], ["Empréstimo", () => null, "EMPRESTIMO"], ["Alimentação", () => row("desconto", "ALIMENTAÇÃO", "", "", "")], ["Outro", () => row("desconto", "", "", "", "")]],
    pagamento: [["Pagamento (Pix/transf.)", () => row("pagamento", "PAGAMENTO", "", "", "")]]
  };
  const SEC = [["provento", "g", "Recebe (salário, transporte, extra)"], ["desconto", "r", "Descontos (vales, adiantamentos, compras, empréstimo)"], ["pagamento", "b", "Pagamentos já feitos"]];

  function totals() {
    let rec = 0, des = 0, pag = 0;
    F.itens.forEach((i) => { const v = num(i.pagar); if (i.tipo === "provento") rec += v; else if (i.tipo === "desconto") des += v; else pag += v; });
    rec = r2(rec); des = r2(des); pag = r2(pag);
    return { rec: rec, des: des, pag: pag, saldo: r2(rec - des - pag), tot: r2(F.itens.reduce((a, i) => a + num(i.total), 0)) };
  }
  function updTotals() {
    const t = totals(); if (!$("pfCR")) return;
    $("pfCR").textContent = money(t.rec); $("pfCD").textContent = money(t.des); $("pfCP").textContent = money(t.pag);
    const s = $("pfCS"); s.textContent = money(t.saldo); s.style.color = t.saldo < 0 ? "#b3452f" : "#1c6b2c";
    $("pfSL").textContent = t.saldo < 0 ? "Funcionária deve à loja" : "A pagar para a funcionária";
    ["g", "r", "b"].forEach((k, n) => { const e = $("pfST" + k); if (e) e.textContent = money([t.rec, t.des, t.pag][n]); });
  }

  function lineHtml(i, n, tipo) {
    const dsc = '<input type="text" data-k="descricao" value="' + esc(i.descricao) + '" placeholder="Descrição">', det = '<input type="text" data-k="detalhe" value="' + esc(i.detalhe) + '" placeholder="Detalhe (ex.: PARCELA 2 DE 6)">';
    const pg = '<input type="text" inputmode="decimal" data-k="pagar" value="' + esc(i.pagar) + '" placeholder="0,00" style="text-align:right">', x = '<button type="button" class="secondary pf-x" data-del="' + n + '" title="Remover">×</button>';
    if (tipo === "provento") return '<div class="pf-line l4" data-n="' + n + '">' + dsc + det + '<input type="text" inputmode="decimal" data-k="total" value="' + esc(i.total) + '" placeholder="0,00" style="text-align:right">' + pg + x + "</div>";
    return '<div class="pf-line l3" data-n="' + n + '">' + dsc + det + pg + x + "</div>";
  }

  function parcModal(base) {
    const old = $("pfParcModal"); if (old) old.remove();
    const ov = document.createElement("div"); ov.id = "pfParcModal"; ov.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px";
    ov.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:440px;width:100%;padding:18px"><h3 style="margin:0 0 10px;color:#6b5a3e">Desconto parcelado</h3><div style="display:flex;flex-wrap:wrap;gap:10px"><div class="field" style="flex:1 1 100%;margin:0"><label>Descrição</label><input type="text" id="pcD" value="' + esc(base) + '"></div><div class="field" style="flex:1 1 120px;margin:0"><label>Valor total (R$)</label><input type="text" id="pcT" inputmode="decimal" placeholder="0,00"></div><div class="field" style="flex:1 1 90px;margin:0"><label>Nº de parcelas</label><input type="number" id="pcN" min="1" value="2"></div><div class="field" style="flex:1 1 90px;margin:0"><label>Parcela deste mês</label><input type="number" id="pcK" min="1" value="1"></div><div class="field" style="flex:1 1 120px;margin:0"><label>Valor da parcela</label><input type="text" id="pcV" inputmode="decimal" placeholder="0,00"></div></div><div class="hint-text" style="margin-top:8px">As próximas parcelas aparecem sozinhas ao abrir o mês seguinte (com "copiar mês anterior" marcado), até a última.</div><div style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end"><button type="button" class="secondary" id="pcX">Cancelar</button><button type="button" class="primary" id="pcOk">Adicionar</button></div></div>';
    document.body.appendChild(ov);
    let manual = false; const calc = () => { if (manual) return; const t = num($("pcT").value), n = Math.max(1, Number($("pcN").value) || 1); $("pcV").value = t > 0 ? fmt(t / n) : ""; };
    $("pcT").addEventListener("input", calc); $("pcN").addEventListener("input", calc); $("pcV").addEventListener("input", () => { manual = true; });
    $("pcX").addEventListener("click", () => ov.remove()); ov.addEventListener("click", (e) => { if (e.target === ov) ov.remove(); });
    $("pcOk").addEventListener("click", () => {
      const n = Math.max(1, Number($("pcN").value) || 1), k = Math.max(1, Math.min(n, Number($("pcK").value) || 1)), t = num($("pcT").value), v = num($("pcV").value);
      if (!(v > 0)) { alert("Informe o valor total ou o valor da parcela."); return; }
      F.itens.push(row("desconto", $("pcD").value.trim(), "PARCELA " + k + " DE " + n, t > 0 ? fmt(t) : "", fmt(v))); ov.remove(); renderFolha();
    });
  }

  function renderFolha() {
    const box = $("pfFolha"), f = funcs.find((x) => x.id === cur);
    $("pfListWrap").style.display = "none"; box.style.display = "";
    box.innerHTML = '<div class="pf-bar"><button type="button" class="secondary" id="pfVoltar">← Voltar aos meses</button></div>' +
      '<h3 style="margin:12px 0 8px">' + esc(f.nome) + " · vendas de " + mesLabel(F.comp) + (F.data ? " · pago em " + dateF(F.data) : "") + (F.existing ? "" : ' <span class="hint-text">(nova, ainda não salva)</span>') + "</h3>" +
      '<div class="pf-bar"><div class="field" style="flex:2 1 220px;margin:0"><label>Referente a</label><input type="text" id="pfTit" value="' + esc(F.titulo) + '"></div><div class="field" style="flex:0 1 160px;margin:0"><label>Data do pagamento</label><input type="date" id="pfData" value="' + esc(F.data) + '"></div></div>' +
      '<div class="pf-cards"><div class="pf-card g"><small>Recebe</small><b id="pfCR"></b></div><div class="pf-card r"><small>Descontos</small><b id="pfCD"></b></div><div class="pf-card b"><small>Já pago</small><b id="pfCP"></b></div><div class="pf-card s"><small id="pfSL">Saldo</small><b id="pfCS"></b></div></div>' +
      SEC.map((s) => {
        const items = F.itens.map((i, n) => ({ i: i, n: n })).filter((o) => o.i.tipo === s[0]);
        const head = s[0] === "provento" ? '<div class="pf-line l4 pf-head"><span>Descrição</span><span>Detalhe</span><span>Valor cheio</span><span>A receber</span><span></span></div>' : "";
        return '<div class="pf-sec ' + s[1] + '"><h4><span>' + s[2] + '</span><span id="pfST' + s[1] + '"></span></h4>' + head +
          (items.length ? items.map((o) => lineHtml(o.i, o.n, s[0])).join("") : '<div class="pf-empty">Nenhum lançamento.</div>') +
          '<div class="pf-add"><span class="hint-text">Adicionar:</span>' + PRESETS[s[0]].map((p, k) => '<button type="button" class="secondary" data-add="' + s[0] + ":" + k + '">+ ' + p[0] + "</button>").join("") + (s[0] === "desconto" ? '<button type="button" class="primary" data-pull="1" style="margin-left:auto">↻ Puxar parcelas do mês anterior</button>' : "") + "</div></div>";
      }).join("") +
      '<div class="pf-total"><button type="button" class="primary" id="pfSalvar">Salvar folha</button><button type="button" class="secondary" id="pfImp">Imprimir</button><button type="button" class="secondary" id="pfRec">Recibo</button><button type="button" class="secondary" id="pfRecEx">Recibo extra + transporte</button>' + (F.existing ? '<button type="button" class="secondary" id="pfDel" style="color:#b3452f">Excluir folha</button>' : "") + '<span id="pfMsg" class="cl-msg"></span></div>';
    updTotals();
    $("pfVoltar").addEventListener("click", async () => { F = null; box.style.display = "none"; box.innerHTML = ""; $("pfListWrap").style.display = ""; await loadFolhas(); });
    box.addEventListener("input", (e) => { const ln = e.target.closest(".pf-line"); if (!ln || !e.target.dataset.k) return; F.itens[Number(ln.dataset.n)][e.target.dataset.k] = e.target.value; updTotals(); });
    box.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", async () => { if (!(await askSenha("Excluir este lançamento"))) return; F.itens.splice(Number(b.dataset.del), 1); renderFolha(); }));
    box.querySelectorAll("[data-add]").forEach((b) => b.addEventListener("click", () => {
      const p = b.dataset.add.split(":"), pr = PRESETS[p[0]][Number(p[1])]; if (pr[2]) { parcModal(pr[2]); return; } const r = pr[1]();
      if (/sal[aá]rio/i.test(r.descricao) && f.salario > 0) { r.total = fmt(f.salario); r.pagar = fmt(f.salario); }
      if (/transporte/i.test(r.descricao) && f.transporte > 0) { r.total = fmt(f.transporte); r.pagar = fmt(f.transporte); }
      F.itens.push(r); renderFolha();
      const ls = $("pfFolha").querySelectorAll('.pf-line[data-n="' + (F.itens.length - 1) + '"] input'); if (ls.length) ls[0].focus();
    }));
    const pull = box.querySelector("[data-pull]");
    if (pull) pull.addEventListener("click", async () => {
      const a = F.comp.split("-"), d0 = new Date(Number(a[0]), Number(a[1]) - 2, 1), pc = d0.getFullYear() + "-" + pad(d0.getMonth() + 1) + "-01";
      const pf = folhas.find((x) => String(x.competencia).slice(0, 10) === pc);
      if (!pf) { alert("Não existe folha salva em " + mesLabel(pc) + "."); return; }
      const r = await supabaseClient.from("folha_itens").select("*").eq("folha_id", pf.id).eq("tipo", "desconto").order("ordem");
      if (r.error) { alert("Erro: " + r.error.message); return; }
      let add = 0, fin = 0;
      (r.data || []).forEach((i) => {
        const m = /PARCELA\s+(\d+)\s+DE\s+(\d+)/i.exec(String(i.detalhe || "")); if (!m) return;
        if (Number(m[1]) >= Number(m[2])) { fin++; return; }
        const nk = Number(m[1]) + 1, dsc = String(i.descricao || "").trim().toUpperCase();
        const dup = F.itens.some((x) => x.tipo === "desconto" && String(x.descricao || "").trim().toUpperCase() === dsc && /PARCELA\s+\d+\s+DE\s+\d+/i.test(x.detalhe));
        if (dup) return;
        F.itens.push(row("desconto", i.descricao, String(i.detalhe).replace(m[0], "PARCELA " + nk + " DE " + m[2]), i.valor_total == null ? "" : fmt(i.valor_total), fmt(Math.abs(i.valor_pagar)))); add++;
      });
      if (!add) { alert("Nenhuma parcela nova para puxar (" + fin + " já quitada(s) ou já lançada(s))."); return; }
      renderFolha(); const mm = $("pfMsg"); if (mm) { mm.className = "cl-msg cl-ok"; mm.textContent = add + " parcela(s) puxada(s). Clique em Salvar folha."; }
    });
    $("pfTit").addEventListener("input", (e) => { F.titulo = e.target.value; }); $("pfData").addEventListener("input", (e) => { F.data = e.target.value; });
    $("pfSalvar").addEventListener("click", saveFolha); $("pfImp").addEventListener("click", printFolha); $("pfRec").addEventListener("click", reciboModal); $("pfRecEx").addEventListener("click", reciboExtraModal);
    if ($("pfDel")) $("pfDel").addEventListener("click", async () => {
      if (!confirm("Excluir a folha de " + mesLabel(F.comp) + " de " + f.nome + "? Isso apaga todas as linhas dela e não pode ser desfeito.")) return;
      if (!(await askSenha("Excluir a folha inteira"))) return;
      const ex = folhas.find((x) => String(x.competencia).slice(0, 10) === F.comp); if (!ex) return;
      const { error } = await supabaseClient.from("folha_mensal").delete().eq("id", ex.id); if (error) { alert("Erro: " + error.message); return; }
      F = null; box.style.display = "none"; box.innerHTML = ""; $("pfListWrap").style.display = ""; await loadFolhas();
    });
  }

  async function saveFolha() {
    const msg = $("pfMsg"); msg.className = "cl-msg";
    const itens = F.itens.filter((i) => i.descricao.trim() || i.detalhe.trim() || num(i.pagar) || num(i.total)).map((i) => ({ tipo: i.tipo, descricao: i.descricao.trim(), detalhe: i.detalhe.trim(), valor_total: i.total === "" ? null : num(i.total), valor_pagar: (i.tipo === "provento" ? 1 : -1) * num(i.pagar) }));
    const { error } = await supabaseClient.rpc("folha_salvar", { p_funcionaria: cur, p_competencia: F.comp, p_titulo: F.titulo, p_data: F.data || null, p_itens: itens });
    if (error) { msg.className = "cl-msg cl-err"; msg.textContent = "Erro ao salvar: " + error.message; return; }
    F.existing = true;
    const { data } = await supabaseClient.from("folha_mensal").select("id, competencia, titulo, data_pagamento, assinado").eq("funcionaria_id", cur).order("competencia", { ascending: false }); folhas = data || [];
    msg.className = "cl-msg cl-ok"; msg.textContent = "Folha salva.";
  }

  function printHtml(html) {
    const fr = document.createElement("iframe"); fr.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0"; fr.srcdoc = html;
    fr.onload = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { alert("Não foi possível imprimir: " + e.message); } setTimeout(() => fr.remove(), 60000); };
    document.body.appendChild(fr);
  }
  const CSS = '@page{size:A4 portrait;margin:15mm}*{box-sizing:border-box}body{margin:0;font:11pt/1.35 Arial,Helvetica,sans-serif;color:#000}table{width:100%;border-collapse:collapse;margin-top:6mm}th,td{border:1px solid #000;padding:1.5mm 2mm;font-size:10pt;text-align:left}th{background:#eee;text-transform:uppercase}td.v,th.v{text-align:right;white-space:nowrap}.neg{color:#a00}.hd{display:flex;justify-content:space-between;font-weight:700}';

  function printFolha() { // PRINT_V2
    const f = funcs.find((x) => x.id === cur), t = totals();
    const sel = (tp) => F.itens.filter((i) => i.tipo === tp && (i.descricao || i.detalhe || num(i.pagar) || num(i.total)));
    const neg = (v) => (v > 0 ? "-" : "") + fmt(v);
    const rec = sel("provento"), des = sel("desconto"), pag = sel("pagamento");
    const sumCheio = r2(rec.reduce((s, i) => s + num(i.total), 0));
    const rowsR = rec.map((i) => "<tr><td>" + esc(i.descricao) + "</td><td>" + esc(i.detalhe) + '</td><td class="v">' + (i.total === "" ? "" : fmt(num(i.total))) + '</td><td class="v">' + (i.pagar === "" ? "" : fmt(num(i.pagar))) + "</td></tr>").join("");
    const rowsN = (list) => list.map((i) => "<tr><td>" + esc(i.descricao) + "</td><td>" + esc(i.detalhe) + '</td><td class="v neg">' + (i.pagar === "" ? "" : neg(num(i.pagar))) + "</td></tr>").join("");
    let h = '<div class="hd"><span>NOME : ' + esc(f.nome) + (f.cpf ? " - CPF " + esc(f.cpf) : "") + (F.titulo ? " / " + esc(F.titulo) : "") + "</span><span>DATA: " + dateF(F.data) + "</span></div>";
    h += '<div class="sec">1) Recebe (salário, transporte, extra)</div><table><thead><tr><th>Pagamento</th><th>Descrição</th><th class="v">Valor cheio</th><th class="v">Com descontos</th></tr></thead><tbody>' + rowsR + '</tbody><tfoot><tr><th colspan="2">Total a receber</th><th class="v">' + fmt(sumCheio) + '</th><th class="v">' + fmt(t.rec) + "</th></tr></tfoot></table>";
    if (des.length) h += '<div class="sec">2) Outros descontos</div><table><thead><tr><th>Pagamento</th><th>Descrição</th><th class="v">Valor</th></tr></thead><tbody>' + rowsN(des) + '</tbody><tfoot><tr><th colspan="2">Total de descontos</th><th class="v neg">' + neg(t.des) + "</th></tr></tfoot></table>";
    if (pag.length) h += '<div class="sec">3) Pagamentos já feitos</div><table><thead><tr><th>Pagamento</th><th>Descrição</th><th class="v">Valor</th></tr></thead><tbody>' + rowsN(pag) + '</tbody><tfoot><tr><th colspan="2">Total já pago</th><th class="v neg">' + neg(t.pag) + "</th></tr></tfoot></table>";
    h += '<div class="sec">Resumo</div><table><tbody><tr><td>Total a receber (com descontos do item 1)</td><td class="v">' + fmt(t.rec) + "</td></tr>" + (des.length ? '<tr><td>(-) Outros descontos</td><td class="v neg">' + neg(t.des) + "</td></tr>" : "") + (pag.length ? '<tr><td>(-) Pagamentos já feitos</td><td class="v neg">' + neg(t.pag) + "</td></tr>" : "") + '<tr><th>' + (t.saldo < 0 ? "SALDO (funcionária deve à loja)" : "SALDO A PAGAR") + '</th><th class="v' + (t.saldo < 0 ? " neg" : "") + '">' + (t.saldo < 0 ? "-" : "") + fmt(Math.abs(t.saldo)) + "</th></tr></tbody></table>";
    printHtml('<!doctype html><html><head><meta charset="utf-8"><style>' + CSS + ".sec{margin-top:7mm;font-weight:700;text-transform:uppercase;font-size:10pt}.sec+table{margin-top:2mm}tfoot th{background:#f4f4f4}</style></head><body>" + h + "</body></html>");
  }

  function reciboExtraModal() {
    const f = funcs.find((x) => x.id === cur), old = $("pfRecModal"); if (old) old.remove();
    const its = F.itens.filter((i) => i.tipo === "provento" && /extra|transporte/i.test(i.descricao) && num(i.pagar) > 0);
    if (!its.length) { alert("Esta folha não tem lançamentos de Extra ou Transporte."); return; }
    const tot = r2(its.reduce((s, i) => s + num(i.pagar), 0));
    const ov = document.createElement("div"); ov.id = "pfRecModal"; ov.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px";
    ov.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:440px;width:100%;padding:18px"><h3 style="margin:0 0 4px;color:#6b5a3e">Recibo de extra + transporte</h3><div class="hint-text" style="margin-bottom:8px">' + esc(f.nome) + " · vendas de " + mesLabel(F.comp) + "</div>" + its.map((i) => '<div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid #f0ece4"><span>' + esc(i.descricao) + (i.detalhe ? " <small>(" + esc(i.detalhe) + ")</small>" : "") + "</span><b>" + money(num(i.pagar)) + "</b></div>").join("") + '<div style="display:flex;justify-content:space-between;padding:8px 0;font-size:1.1rem"><span>Total</span><b>' + money(tot) + '</b></div><div style="display:flex;flex-wrap:wrap;gap:10px"><div class="field" style="flex:1 1 120px;margin:0"><label>Forma</label><select id="reF"><option>Pix</option><option>Dinheiro</option><option>Transferência</option></select></div><div class="field" style="flex:1 1 140px;margin:0"><label>Data do pagamento</label><input type="date" id="reD" value="' + esc(F.data || today()) + '"></div></div><div style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end"><button type="button" class="secondary" id="reX">Fechar</button><button type="button" class="primary" id="reP">Imprimir recibo</button></div></div>';
    document.body.appendChild(ov);
    $("reX").addEventListener("click", () => ov.remove()); ov.addEventListener("click", (e) => { if (e.target === ov) ov.remove(); });
    $("reP").addEventListener("click", () => {
      const rows = its.map((i) => "<tr><td>" + esc(i.descricao) + "</td><td>" + esc(i.detalhe) + '</td><td class="v">' + fmt(num(i.pagar)) + "</td></tr>").join("");
      printHtml('<!doctype html><html><head><meta charset="utf-8"><style>@page{size:A4 portrait;margin:25mm}body{font:12pt/1.6 Arial,Helvetica,sans-serif;color:#000}h1{text-align:center;font-size:15pt;margin:0 0 12mm}p{margin:0 0 4mm}table{width:100%;border-collapse:collapse;margin:6mm 0}th,td{border:1px solid #000;padding:2mm 3mm;text-align:left}th{background:#eee}td.v,th.v{text-align:right;white-space:nowrap}.sig{margin-top:25mm}</style></head><body><h1>RECIBO DE PAGAMENTO - EXTRA E TRANSPORTE</h1><p><b>Nome:</b> ' + esc(f.nome) + "</p>" + (f.cpf ? "<p><b>CPF:</b> " + esc(f.cpf) + "</p>" : "") + "<p><b>Referente a:</b> vendas de " + mesLabel(F.comp) + '</p><table><thead><tr><th>Descrição</th><th>Detalhe</th><th class="v">Valor (R$)</th></tr></thead><tbody>' + rows + '</tbody><tfoot><tr><th colspan="2">Total</th><th class="v">' + fmt(tot) + "</th></tr></tfoot></table><p><b>Forma:</b> " + esc($("reF").value) + "</p><p><b>Data do pagamento:</b> " + dateF($("reD").value) + '</p><p style="margin-top:12mm">Declaro ter recebido a quantia de R$ ' + fmt(tot) + " referente a extras e transporte do período informado.</p><p class=\"sig\">Assinatura da funcionária: ______________________________________</p></body></html>");
    });
  }

  function reciboModal() {
    const f = funcs.find((x) => x.id === cur), old = $("pfRecModal"); if (old) old.remove();
    const pg = F.itens.filter((i) => i.tipo === "pagamento" && num(i.pagar) > 0), t = totals();
    const v0 = pg.length ? num(pg[pg.length - 1].pagar) : (t.saldo > 0 ? t.saldo : 0);
    const ov = document.createElement("div"); ov.id = "pfRecModal"; ov.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px";
    ov.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:420px;width:100%;padding:18px"><h3 style="margin:0 0 10px;color:#6b5a3e">Recibo de pagamento</h3><div class="hint-text" style="margin-bottom:8px">' + esc(f.nome) + " · " + mesLabel(F.comp) + '</div><div style="display:flex;flex-wrap:wrap;gap:10px"><div class="field" style="flex:1 1 120px;margin:0"><label>Valor (R$)</label><input type="text" id="rcV" inputmode="decimal" value="' + fmt(v0) + '"></div><div class="field" style="flex:1 1 120px;margin:0"><label>Forma</label><select id="rcF"><option>Pix</option><option>Dinheiro</option><option>Transferência</option></select></div><div class="field" style="flex:1 1 140px;margin:0"><label>Data do pagamento</label><input type="date" id="rcD" value="' + esc(F.data || today()) + '"></div></div><div style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end"><button type="button" class="secondary" id="rcX">Fechar</button><button type="button" class="primary" id="rcP">Imprimir recibo</button></div></div>';
    document.body.appendChild(ov);
    $("rcX").addEventListener("click", () => ov.remove()); ov.addEventListener("click", (e) => { if (e.target === ov) ov.remove(); });
    $("rcP").addEventListener("click", () => {
      const v = num($("rcV").value); if (!(v > 0)) { alert("Informe o valor."); return; }
      printHtml('<!doctype html><html><head><meta charset="utf-8"><style>@page{size:A4 portrait;margin:25mm}body{font:12pt/1.6 Arial,Helvetica,sans-serif;color:#000}h1{text-align:center;font-size:15pt;margin:0 0 12mm}p{margin:0 0 4mm}.sig{margin-top:25mm}</style></head><body><h1>RECIBO DE PAGAMENTO</h1><p><b>Nome:</b> ' + esc(f.nome) + "</p>" + (f.cpf ? "<p><b>CPF:</b> " + esc(f.cpf) + "</p>" : "") + "<p><b>Período:</b> " + mesLabel(F.comp) + "</p><p><b>Valor:</b> R$ " + fmt(v) + "</p><p><b>Forma:</b> " + esc($("rcF").value) + "</p><p><b>Data do pagamento:</b> " + dateF($("rcD").value) + '</p><p style="margin-top:12mm">Declaro ter recebido a quantia descrita acima referente ao meu salário do período informado.</p><p class="sig">Assinatura da funcionária: ______________________________________</p></body></html>');
    });
  }

  function boot() {
    let n = 0; const iv = setInterval(() => { if (inject() || ++n > 40) clearInterval(iv); }, 250);
    const prev = window.showView;
    if (typeof prev === "function") window.showView = function (v) { const r = prev.apply(this, arguments); if (v === "funcionaria" && $("viewFuncionaria")) load(); return r; };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
