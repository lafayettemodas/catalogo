// Crediário (TESTE): saldo, pagamentos livres e extrato por cliente. Dados no banco (crediario_compras / crediario_pagamentos).
// A compra é lançada automaticamente pelo banco quando um pedido "Crediário" é confirmado (sem duplicar).
(function crediario() {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const dateF = (d) => { if (!d) return "-"; const [y, m, dd] = String(d).slice(0, 10).split("-"); return dd + "/" + m + "/" + y; };
  const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const parseBR = (s) => { s = String(s || "").trim().replace(/[R$\s]/g, ""); if (!s) return NaN; if (s.includes(",")) s = s.replace(/\./g, "").replace(",", "."); return Number(s); };
  const COLORS = { "Em aberto": ["#fdecea", "#b3452f"], "Parcial": ["#fff4dc", "#8a5a00"], "Quitada": ["#e5f4e8", "#1c6b2c"], "Quitado": ["#e5f4e8", "#1c6b2c"], "Sem crediário": ["#eee", "#666"] };
  const dist = (p) => (p.distribuicao || []).map((d) => "#" + d.numero + " " + money(d.valor)).join(" · ") || "-";
  const badge = (t) => { const c = COLORS[t] || COLORS["Sem crediário"]; return '<span style="display:inline-block;padding:2px 10px;border-radius:999px;font-size:.78rem;font-weight:700;background:' + c[0] + ";color:" + c[1] + '">' + esc(t) + "</span>"; };

  const EYE_ON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  const eyeVal = (v) => '<span style="display:inline-flex;align-items:center;gap:6px"><strong class="cr-ev" data-v="' + esc(money(v)) + '">••••••</strong><button type="button" class="cr-eye" title="Mostrar ou ocultar o valor" aria-label="Mostrar ou ocultar o valor" style="border:0;background:none;cursor:pointer;padding:2px;color:#7a5c3e;line-height:0">' + EYE_OFF + "</button></span>";
  const TRASH = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>';
  let MAIN_ADMIN = false; // somente o administrador principal ve a lixeira
  const MAIN_ADMIN_EMAIL = "lafayettemodas@gmail.com";
  async function loadMainAdmin() {
    try { const { data } = await supabaseClient.auth.getSession(); MAIN_ADMIN = String((data && data.session && data.session.user && data.session.user.email) || "").toLowerCase() === MAIN_ADMIN_EMAIL; } catch (e) { MAIN_ADMIN = false; }
  }
  const trashBtn = (id) => !MAIN_ADMIN ? "" : '<button type="button" data-delpg="' + esc(id) + '" title="Excluir pagamento" aria-label="Excluir pagamento" style="border:0;background:none;cursor:pointer;color:#c0392b;padding:4px;line-height:0">' + TRASH + "</button>";
  // janela de senha para excluir pagamento (a senha e validada no banco de dados)
  function askPassword(texto) {
    return new Promise((resolve) => {
      const ov = document.createElement("div");
      ov.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:99999";
      ov.innerHTML = '<div style="background:#fff;border-radius:14px;padding:20px;max-width:400px;width:92%;box-shadow:0 10px 40px rgba(0,0,0,.3)"><h4 style="margin:0 0 8px">Excluir pagamento</h4><p class="hint-text" style="margin:0 0 10px" id="pwTxt"></p><input type="password" id="pwIn" placeholder="Senha do administrador" autocomplete="off" style="width:100%;box-sizing:border-box;padding:10px;border:1px solid #ccc;border-radius:8px"><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button type="button" class="secondary" id="pwNo">Cancelar</button><button type="button" id="pwOk" style="background:#b3452f;color:#fff;border:0;border-radius:999px;padding:8px 16px;font-weight:700;cursor:pointer">Excluir</button></div></div>';
      document.body.appendChild(ov);
      ov.querySelector("#pwTxt").textContent = texto;
      const inp = ov.querySelector("#pwIn"); inp.focus();
      const close = (v) => { ov.remove(); resolve(v); };
      ov.querySelector("#pwNo").addEventListener("click", () => close(null));
      ov.querySelector("#pwOk").addEventListener("click", () => { if (!inp.value) { inp.focus(); return; } close(inp.value); });
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") ov.querySelector("#pwOk").click(); if (e.key === "Escape") close(null); });
    });
  }
  async function render(box, cli, paidId) {
    await loadMainAdmin();
    const card = box.parentNode;
    const tem = await supabaseClient.rpc("crediario_tem", { p_cliente: cli.id });
    if (!tem.error && tem.data === false) { box.innerHTML = ""; if (card) card.style.display = "none"; const pc0 = document.getElementById("fcPagCard"); if (pc0) pc0.style.display = "none"; return; }
    if (card) card.style.display = "";
    box.innerHTML = '<span class="hint-text">Carregando...</span>';
    const [rs, pe] = await Promise.all([
      supabaseClient.rpc("crediario_resumo", { p_cliente: cli.id }),
      supabaseClient.rpc("crediario_pendentes_cliente", { p_cliente: cli.id }),
    ]);
    if (rs.error) { box.innerHTML = '<span class="cl-err">Erro: ' + esc(rs.error.message) + "</span>"; return; }
    const r = rs.data, pend = pe.data || [], saldo = Number(r.saldo);
    const pmap = {};
    try { const ids = (r.compras || []).map((c) => c.pedido_id).filter(Boolean); if (ids.length) { const { data: pp } = await supabaseClient.from("pedidos").select("id, parcelas, parcela_valor, total").in("id", ids); (pp || []).forEach((p) => { if (p.parcelas) pmap[p.id] = { n: p.parcelas, v: p.parcela_valor != null ? Number(p.parcela_valor) : Number(p.total) / p.parcelas }; }); const { data: px } = await supabaseClient.from("pedido_parcelas").select("pedido_id, parcelas, parcela_valor").in("pedido_id", ids); (px || []).forEach((p) => { const tot = ((r.compras || []).find((c) => c.pedido_id === p.pedido_id) || {}).valor; pmap[p.pedido_id] = { n: p.parcelas, v: p.parcela_valor != null ? Number(p.parcela_valor) : Number(tot) / p.parcelas }; }); } } catch (e) { }
    const parcBtn = (c) => ' <button type="button" data-pe="' + esc(c.pedido_id) + '" title="Editar parcelas" style="border:1px solid #d9c9a8;background:#fff;border-radius:6px;cursor:pointer;padding:0 6px;font-size:.8rem">✎</button>';
    const parcTxt0 = (c) => { const pt0 = promTxt(c); if (pt0) return esc(pt0); const m = pmap[c.pedido_id]; if (!m) { const mm = String(c.observacoes || "").match(/(\d+\s*\+\s*)?\d+\s*[x×]\s*[\d.,]*/i); return mm ? esc(mm[0].trim()) : "-"; } const f = (x) => x.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); const rest = (Number(c.saldo) > 0 && m.v > 0) ? Math.ceil(Number(c.saldo) / m.v - 1e-9) : 0; return m.n + "x " + f(m.v) + (rest ? '<br><small class="hint-text">saldo = ' + rest + " parcela(s)</small>" : ""); };
    const promMap = {};
    try { const ids2 = (r.compras || []).map((c) => c.pedido_id).filter(Boolean); if (ids2.length) { const { data: prm } = await supabaseClient.from("pedido_promissoria").select("pedido_id, parcelas, parcela_valor, entrada_valor").in("pedido_id", ids2); (prm || []).forEach((p) => { promMap[p.pedido_id] = p; if (p.parcelas && p.parcela_valor != null) pmap[p.pedido_id] = { n: p.parcelas, v: Number(p.parcela_valor) }; }); } } catch (e) { }
    const promTxt = (c) => { const pm = promMap[c.pedido_id]; if (!pm) return ""; const f = (x) => Number(x).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); const n = pm.parcelas, tot = Math.round(Number(c.valor) * 100), ent = Number(pm.entrada_valor) || 0, entC = Math.round(ent * 100), u = pm.parcela_valor != null ? Math.round(Number(pm.parcela_valor) * 100) : Math.round((tot - entC) / n), last = tot - entC - u * (n - 1); let s = ent > 0 ? "Entrada " + f(ent) + " + " : ""; s += (n === 1 || last === u) ? n + "x " + f(u / 100) : (n - 1) + "x " + f(u / 100) + " + 1x " + f(last / 100); return s; };
    const parcPlain = (c) => { const pt = promTxt(c); if (pt) return pt; const m = pmap[c.pedido_id]; if (m) return m.n + "x " + m.v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); const mm = String(c.observacoes || "").match(/(\d+\s*\+\s*)?\d+\s*[x×]\s*[\d.,]*/i); return mm ? mm[0].trim() : ""; };
    const parcTxt = (c) => '<span data-pt="' + esc(c.pedido_id) + '">' + parcTxt0(c) + "</span>";
    const hojeP = (r.pagamentos || []).filter((p) => String(p.data).slice(0, 10) === today());
    const hojeTot = hojeP.reduce((a, p) => a + Number(p.valor || 0), 0);
    const comprasTab = (r.compras || []).filter((c) => !/quit/i.test(c.situacao)).sort((a, b) => String(b.data).localeCompare(String(a.data)) || Number(b.numero) - Number(a.numero));
    const abertas = r.compras.filter((c) => Number(c.saldo) > 0);
    const token = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random();
    let h = '<div style="display:flex;flex-wrap:wrap;gap:18px;align-items:center;margin-bottom:10px">' +
      "<div>" + badge(r.status) + '</div><div><div class="hint-text" style="margin:0">Saldo devedor</div><div style="font-size:1.5rem;font-weight:800;color:' + (saldo > 0 ? "#b3452f" : "#1c6b2c") + '">' + money(saldo) + "</div></div>" +
      '<div><div class="hint-text" style="margin:0">Total em compras</div>' + eyeVal(r.total_compras) + '</div><div><div class="hint-text" style="margin:0">Total pago</div>' + eyeVal(r.total_pago) + "</div>" +
      '<div style="margin-left:auto;display:flex;flex-direction:column;gap:8px;align-items:stretch"><button type="button" id="crWaExt" style="background:#25D366;color:#fff;border:0;border-radius:999px;padding:10px 18px;font-weight:700;cursor:pointer">Enviar WhatsApp</button><button type="button" class="secondary" id="crPrint">Imprimir Extrato</button></div></div>';
    const cred = Number(r.credito) || 0;
    const credAb = (r.compras || []).filter((c) => Number(c.saldo) > 0 && !/cancel/i.test(c.situacao));
    if (cred > 0) {
      h += '<div style="background:#fff4dc;border:1px solid #f0dca8;border-radius:10px;padding:12px;margin:10px 0"><strong>Lembrete: há ' + money(cred) + " pago de pedido cancelado. Escolha onde abater esse valor.</strong>";
      if (credAb.length && saldo > 0) {
        h += '<div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:8px;align-items:flex-end">' +
          '<div class="field" style="flex:2 1 240px;margin:0"><label>Abater em</label><select id="crCredDest"><option value="">Saldo total (compras mais antigas primeiro)</option>' +
          credAb.map((c) => '<option value="' + esc(c.pedido_id) + '">Pedido #' + c.numero + " · " + dateF(c.data) + " · saldo " + money(c.saldo) + "</option>").join("") + "</select></div>" +
          '<div class="field" style="flex:1 1 130px;margin:0"><label>Valor (R$)</label><input type="text" id="crCredVal" inputmode="decimal" placeholder="' + Math.min(cred, saldo).toFixed(2).replace(".", ",") + '"></div>' +
          '<button type="button" class="primary" id="crCredBtn">Abater crédito</button><span id="crCredMsg" class="cl-msg"></span></div>' +
          '<div class="hint-text" style="margin:4px 0 0">Deixe o valor em branco para usar o máximo possível.</div>';
      } else h += '<div class="hint-text" style="margin:4px 0 0">Não há saldo devedor no momento; o valor fica como crédito do cliente.</div>';
      h += "</div>";
    }
    if ((r.creditos_usados || []).length) {
      h += '<div class="hint-text" style="margin:6px 0">Crédito de pagamento anterior já abatido: ' + r.creditos_usados.map((u) => money(u.valor) + " em " + dateF(u.data)).join("; ") + ".</div>";
    }
    const paid = paidId ? r.pagamentos.find((p) => p.id === paidId) : null;
    if (paid) {
      h += '<div style="background:#e9f7ec;border:1px solid #b8e0c0;border-radius:12px;padding:12px 14px;margin:8px 0"><strong style="color:#1c6b2c">Pagamento registrado — comprovante nº ' + paid.numero + "</strong><div style=\"margin:4px 0 10px\">" + money(paid.valor) + " em " + esc(paid.forma) + " · saldo restante " + money(paid.saldo_restante) + '</div><button type="button" data-wa="' + esc(paid.id) + '" style="background:#25D366;color:#fff;border:0;border-radius:999px;padding:10px 18px;font-weight:700;cursor:pointer">Enviar comprovante WhatsApp</button> <button type="button" class="secondary" data-pdf="' + esc(paid.id) + '">Gerar PDF / Imprimir</button></div>';
    }
    if (pend.length) {
      h += '<div style="background:#fff8e6;border:1px solid #f0dca8;border-radius:10px;padding:10px 12px;margin:8px 0"><strong>Pedidos antigos em Crediário ainda não lançados na conta</strong><div class="hint-text" style="margin:2px 0 6px">Lance somente os que ainda estão em aberto.</div>' +
        pend.map((p) => '<div style="display:flex;gap:10px;align-items:center;padding:3px 0"><span>#' + p.numero + " · " + dateF(p.data_venda) + " · " + money(p.total) + '</span><button type="button" class="secondary" data-lanc="' + esc(p.id) + '">Lançar</button></div>').join("") + "</div>";
    }
    if (saldo > 0) {
      h += '<div style="border:1px solid #c9dff2;background:#fff;border-radius:12px;padding:12px;margin:10px 0"><strong>Registrar pagamento</strong><div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:8px">' +
        '<div class="field" style="flex:1 1 230px;margin:0"><label>Abater de</label><select id="crModo"><option value="total">Saldo total (compras mais antigas primeiro)</option><option value="pedido">Uma compra específica</option></select></div>' +
        '<div class="field" id="crPedWrap" style="flex:5 1 520px;min-width:300px;margin:0;display:none"><label>Compra</label><select id="crPed" style="width:100%">' + abertas.map((c) => '<option value="' + esc(c.pedido_id) + '">#' + c.numero + " - " + dateF(c.data) + (parcPlain(c) ? " - " + parcPlain(c) : "") + "</option>").join("") + "</select></div>" +
        '<div class="field" style="flex:1 1 130px;margin:0"><label>Valor (R$)</label><input type="text" id="crVal" inputmode="decimal" placeholder="0,00"></div>' +
        '<div class="field" style="flex:1 1 130px;margin:0"><label>Forma</label><select id="crForma"><option>Pix</option><option>Dinheiro</option><option>Cartão</option></select></div>' +
        '<div class="field" style="flex:1 1 140px;margin:0"><label>Data</label><input type="date" id="crData" readonly tabindex="-1" style="pointer-events:none;background:#f3efe9"></div>' +
        '<div class="field" style="flex:2 1 180px;margin:0"><label>Observação</label><input type="text" id="crObs"></div></div>' +
        '<div id="crInfo" class="hint-text" style="margin:8px 0 0"></div><div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:8px;align-items:center"><button type="button" class="primary" id="crPay">Receber pagamento</button><button type="button" class="secondary" id="crSim">Simular pagamento</button><button type="button" class="secondary" id="crAll">Quitar</button><span id="crHoje" style="margin-left:6px;padding:7px 12px;border-radius:999px;background:#e8f5e9;border:1px solid #bfe0c3;color:#256029;font-weight:600;white-space:nowrap">Recebido hoje: ' + money(hojeTot) + (hojeP.length ? " (" + hojeP.length + " pagamento" + (hojeP.length > 1 ? "s" : "") + ")" : "") + '</span><span id="crMsg" class="cl-msg"></span></div></div>';
    }
    h += "<h5 style=\"margin:14px 0 6px\">Compras no crediário</h5>";
    h += comprasTab.length ? '<div class="table-wrap"><table style="min-width:0"><thead><tr><th>Pedido</th><th>Data</th><th>Valor</th><th>Abatido</th><th>Saldo</th><th>Parcelas</th><th>Situação</th><th></th></tr></thead><tbody>' +
      comprasTab.map((c) => "<tr><td>#" + c.numero + "</td><td>" + dateF(c.data) + "</td><td>" + money(c.valor) + "</td><td>" + money(c.pago) + "</td><td>" + money(c.saldo) + "</td><td>" + parcTxt(c) + "</td><td>" + badge(c.situacao) + '</td><td><div style="display:flex;flex-direction:column;gap:4px;align-items:stretch"><button type="button" class="primary" style="width:72%;align-self:center;padding:4px 8px;font-size:.74rem;white-space:nowrap" data-pv="' + esc(c.pedido_id) + '">Compra</button><button type="button" class="primary" style="width:100%;padding:6px 10px;font-size:.8rem;white-space:nowrap" data-prom="' + esc(c.pedido_id) + '" title="Gerar promissória 10 x 18 cm">Gerar Promissória</button></div></td></tr>').join("") + "</tbody></table></div>" :
      '<p class="hint-text">Nenhuma compra em aberto no crediário. As compras quitadas ficam no histórico de compras.</p>';
    h += "<h5 style=\"margin:14px 0 6px\">Pagamentos recebidos</h5>";
    h += r.pagamentos.length ? '<div class="table-wrap"><table style="min-width:0"><thead><tr><th>Data</th><th>Valor</th><th>Forma</th><th>Abatido de</th><th>Obs.</th><th>Comprovante</th><th></th></tr></thead><tbody>' +
      r.pagamentos.map((p) => "<tr><td>" + dateF(p.data) + "</td><td>" + money(p.valor) + "</td><td>" + esc(p.forma) + "</td><td>" + dist(p) + "</td><td>" + esc(p.obs || "") + "</td><td style=\"white-space:nowrap\">nº " + p.numero + ' <button type="button" data-wa="' + esc(p.id) + '" style="background:#25D366;color:#fff;border:0;border-radius:999px;padding:4px 10px;font-weight:700;cursor:pointer">WhatsApp</button> <button type="button" class="secondary" data-pdf="' + esc(p.id) + '">PDF</button></td><td style="width:1%">' + trashBtn(p.id) + '</td></tr>').join("") + "</tbody></table></div>" :
      '<p class="hint-text">Nenhum pagamento registrado.</p>';
    const PAG_MARK = '<h5 style="margin:14px 0 6px">Pagamentos recebidos</h5>';
    const pi = h.indexOf(PAG_MARK); const pagHtml = pi >= 0 ? h.slice(pi + PAG_MARK.length) : ""; if (pi >= 0) h = h.slice(0, pi);
    box.innerHTML = h;
    let pc = document.getElementById("fcPagCard");
    if (!pc && card && card.parentNode) { pc = document.createElement("div"); pc.id = "fcPagCard"; pc.style.cssText = "border:1px solid #e7e2da;background:#fff;border-radius:14px;padding:16px;margin:14px 0"; card.parentNode.insertBefore(pc, card.nextSibling); }
    if (pc) { pc.style.display = ""; pc.innerHTML = '<h4 style="margin:0 0 10px">Pagamentos recebidos</h4>' + pagHtml; }
    box.querySelectorAll("button[data-pv]").forEach((b) => b.addEventListener("click", () => { if (window.pvOpenOrder) window.pvOpenOrder(b.dataset.pv); }));
    box.querySelectorAll("button[data-prom]").forEach((b) => b.addEventListener("click", () => {
      const c = (r.compras || []).find((x) => x.pedido_id === b.dataset.prom); if (!c) return;
      const m = pmap[c.pedido_id]; let n = m ? m.n : 0, v = m ? m.v : 0;
      if (!n) { const mm = String(c.observacoes || "").match(/(\d+)\s*[x×]\s*([\d.,]+)?/i); if (mm) { n = parseInt(mm[1], 10); v = mm[2] ? parseFloat(mm[2].replace(/\./g, "").replace(",", ".")) : 0; } }
      if (!n) n = 1; if (!(v > 0)) v = Number(c.valor) / n;
      const pays = []; (r.pagamentos || []).forEach((p) => (p.distribuicao || []).forEach((d) => { if (String(d.numero) === String(c.numero)) pays.push({ d: String(p.data).slice(0, 10), v: Number(d.valor), f: p.forma }); })); pays.sort((x, y) => x.d.localeCompare(y.d));
      promissoria(cli, c, n, v, pays);
    }));
    const simBtn = box.querySelector("#crSim");
    if (simBtn) simBtn.addEventListener("click", () => {
      const old = document.getElementById("crSimModal"); if (old) old.remove();
      const ord = abertas.slice().sort((a, b) => String(a.data).localeCompare(String(b.data)) || Number(a.numero) - Number(b.numero));
      const cents = (x) => Math.round(Number(x) * 100);
      const blocos = ord.map((c) => {
        const S = cents(c.saldo); let m = pmap[c.pedido_id];
        if (!m) { const mm = String(c.observacoes || "").match(/(\d+)\s*[x×]\s*([\d.,]+)/i); if (mm) { const vv = parseFloat(mm[2].replace(/\./g, "").replace(",", ".")); if (vv > 0) m = { n: parseInt(mm[1], 10), v: vv }; } }
        const v = m && m.v > 0 ? cents(m.v) : 0; const ps = [];
        if (!v) ps.push(S); else { const cnt = Math.max(1, Math.round(S / v)); for (let i = 0; i < cnt; i++) ps.push(i === cnt - 1 ? S - v * (cnt - 1) : v); }
        return { c, S, ps, k: 0, unit: v ? v : S, txt: parcPlain(c) };
      });
      const sumK = (b) => b.ps.slice(0, b.k).reduce((a, x) => a + x, 0);
      const ov = document.createElement("div"); ov.id = "crSimModal";
      ov.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px";
      const btn = "width:34px;height:34px;border-radius:50%;border:1px solid #c9b48a;background:#fff;font-size:1.2rem;cursor:pointer;line-height:1";
      ov.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:560px;width:100%;max-height:92vh;display:flex;flex-direction:column;border:1px solid #e8dcc8">' +
        '<div style="padding:14px 18px 8px"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0;color:#6b5a3e">Simular pagamento</h3><button type="button" class="secondary" id="smX">Fechar</button></div>' +
        '<div class="hint-text" style="margin-top:6px">' + esc(cli.nome) + ' · saldo devedor <strong>' + money(saldo) + '</strong><br>Escolha quantas parcelas de cada compra. Só simulação, nada é gravado.</div></div>' +
        '<div style="padding:0 18px;overflow:auto;flex:1">' + blocos.map((b, i) => '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid #efe6d3;padding:10px 0">' +
          '<div style="min-width:0"><div style="font-weight:600;color:#4a3d28">#' + b.c.numero + ' · ' + dateF(b.c.data) + '</div><div class="hint-text" style="margin:0">' + (b.txt ? b.txt + ' · ' : '') + 'saldo ' + money(b.c.saldo) + '</div></div>' +
          '<div style="display:flex;align-items:center;gap:8px"><button type="button" style="' + btn + '" data-m="' + i + '">−</button><div style="text-align:center;min-width:64px"><div style="font-size:1.1rem;font-weight:700" id="smK' + i + '">0</div><div class="hint-text" style="margin:0;font-size:.7rem">de ' + b.ps.length + ' parcela(s)</div></div><button type="button" style="' + btn + '" data-p="' + i + '">+</button>' +
          '<div style="min-width:92px;text-align:right;font-weight:600" id="smV' + i + '">R$ 0,00</div></div></div>').join("") + "</div>" +
        '<div style="padding:12px 18px 16px;border-top:1px solid #e8dcc8;background:#f8f1e3;border-radius:0 0 14px 14px"><div style="display:flex;justify-content:space-between;align-items:baseline"><span>Total a pagar</span><strong id="smTotal" style="font-size:1.5rem;color:#6b3f1d">R$ 0,00</strong></div>' +
        '<div style="display:flex;justify-content:space-between;margin-top:4px"><span class="hint-text" style="margin:0">Saldo devedor após</span><strong id="smApos">' + money(saldo) + '</strong></div>' +
        '<div style="margin-top:10px;display:flex;gap:8px"><button type="button" class="secondary" id="smNext">1 parcela de cada</button><button type="button" class="secondary" id="smClear">Limpar</button></div></div></div>';
      document.body.appendChild(ov);
      const q = (id) => ov.querySelector("#" + id);
      const draw = () => { let tot = 0; blocos.forEach((b, i) => { const s = sumK(b); tot += s; q("smK" + i).textContent = b.k; q("smV" + i).textContent = money(s / 100); }); q("smTotal").textContent = money(tot / 100); q("smApos").textContent = money((cents(saldo) - tot) / 100); };
      ov.addEventListener("click", (e) => {
        const t = e.target; if (t === ov) { ov.remove(); return; }
        if (t.dataset && t.dataset.p !== undefined) { const b = blocos[t.dataset.p]; if (b.k < b.ps.length) b.k++; draw(); }
        if (t.dataset && t.dataset.m !== undefined) { const b = blocos[t.dataset.m]; if (b.k > 0) b.k--; draw(); }
      });
      q("smNext").addEventListener("click", () => { blocos.forEach((b) => { b.k = Math.min(1, b.ps.length); }); draw(); });
      q("smClear").addEventListener("click", () => { blocos.forEach((b) => { b.k = 0; }); draw(); });
      q("smX").addEventListener("click", () => ov.remove());
      draw();
    });
    box.querySelectorAll("button[data-pe]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.pe, c = (r.compras || []).find((x) => x.pedido_id === id) || {}, m = pmap[id];
      const ob = String(c.observacoes || "").match(/(\d+)\s*[x×]\s*([\d.,]+)?/i);
      const n0 = m ? m.n : (ob ? parseInt(ob[1], 10) : 1);
      const v0 = m ? m.v : (ob && ob[2] ? parseFloat(ob[2].replace(/\./g, "").replace(",", ".")) : Number(c.valor) / n0);
      const td = b.parentNode;
      td.innerHTML = '<div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap"><input type="number" min="1" max="24" value="' + n0 + '" id="peN" style="width:56px"> x <input type="text" inputmode="decimal" id="peV" value="' + (isFinite(v0) ? v0.toFixed(2).replace(".", ",") : "") + '" style="width:90px"><button type="button" class="primary" id="peOk" style="padding:3px 10px">Salvar</button><button type="button" class="secondary" id="peNo" style="padding:3px 10px">Cancelar</button><span id="peMsg" class="cl-msg"></span></div>';
      const nI = td.querySelector("#peN"), vI = td.querySelector("#peV");
      nI.addEventListener("input", () => { const n = Math.max(1, parseInt(nI.value, 10) || 1); vI.value = (Number(c.valor) / n).toFixed(2).replace(".", ","); });
      td.querySelector("#peNo").addEventListener("click", () => render(box, cli, paidId));
      td.querySelector("#peOk").addEventListener("click", async () => {
        const n = parseInt(nI.value, 10), v = parseFloat(String(vI.value).replace(/\./g, "").replace(",", "."));
        if (!(n >= 1 && n <= 24)) { td.querySelector("#peMsg").textContent = "Parcelas de 1 a 24."; return; }
        if (!(v >= 0)) { td.querySelector("#peMsg").textContent = "Valor inválido."; return; }
        td.querySelector("#peOk").disabled = true;
        const { error } = await supabaseClient.rpc("pedido_parcelas_salvar", { p_pedido: id, p_parcelas: n, p_valor: v });
        if (error) { td.querySelector("#peMsg").textContent = "Erro: " + error.message; td.querySelector("#peOk").disabled = false; return; }
        render(box, cli, paidId);
      });
    }));
    box.querySelectorAll("button[data-lanc]").forEach((b) => b.addEventListener("click", async () => {
      b.disabled = true;
      const { error } = await supabaseClient.rpc("crediario_lancar_pedido", { p_pedido: b.dataset.lanc });
      if (error) { alert("Erro: " + error.message); b.disabled = false; return; }
      render(box, cli);
    }));
    box.querySelectorAll("button[data-wa]").forEach((b) => b.addEventListener("click", () => sendWa(cli, r.pagamentos.find((p) => p.id === b.dataset.wa))));
    box.querySelectorAll("button[data-pdf]").forEach((b) => b.addEventListener("click", () => printComprovante(cli, r.pagamentos.find((p) => p.id === b.dataset.pdf))));
    if (pc) {
      pc.querySelectorAll("button[data-wa]").forEach((b) => b.addEventListener("click", () => sendWa(cli, r.pagamentos.find((p) => p.id === b.dataset.wa))));
      pc.querySelectorAll("button[data-pdf]").forEach((b) => b.addEventListener("click", () => printComprovante(cli, r.pagamentos.find((p) => p.id === b.dataset.pdf))));
    }
    const waExt = box.querySelector("#crWaExt"); if (waExt) waExt.addEventListener("click", () => sendWaExtrato(cli, r));
    const cb = box.querySelector("#crCredBtn");
    if (cb) cb.addEventListener("click", async () => {
      const m = box.querySelector("#crCredMsg"), dest = box.querySelector("#crCredDest").value, raw = box.querySelector("#crCredVal").value.trim();
      const v = raw ? parseBR(raw) : null; m.className = "cl-msg cl-err";
      if (raw && !(v > 0)) { m.textContent = "Valor inválido."; return; }
      if (!confirm("Abater " + (v ? money(v) : "o crédito disponível") + (dest ? " no pedido selecionado" : " no saldo total") + " de " + cli.nome + "?")) return;
      cb.disabled = true;
      const tok = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random();
      const { error } = await supabaseClient.rpc("crediario_usar_credito", { p_cliente: cli.id, p_valor: v, p_token: tok, p_pedido: dest || null });
      if (error) { m.textContent = "Erro: " + error.message; cb.disabled = false; return; }
      render(box, cli);
    });
    (pc || box).querySelectorAll("button[data-delpg]").forEach((b) => b.addEventListener("click", async () => {
      const p = r.pagamentos.find((x) => x.id === b.dataset.delpg); if (!p) return;
      const senha = await askPassword("Pagamento nº " + p.numero + " de " + money(p.valor) + " (" + dateF(p.data) + " · " + p.forma + "). O valor volta para o saldo devedor das compras abatidas.");
      if (senha === null) return;
      b.disabled = true;
      const { error } = await supabaseClient.rpc("crediario_excluir_pagamento", { p_pagamento: p.id, p_senha: senha });
      if (error) { alert("Não foi possível excluir: " + error.message); b.disabled = false; return; }
      render(box, cli);
    }));
    box.querySelectorAll(".cr-eye").forEach((b) => b.addEventListener("click", () => {
      const s = b.parentNode.querySelector(".cr-ev"), shown = s.dataset.on === "1";
      s.textContent = shown ? "••••••" : s.dataset.v; s.dataset.on = shown ? "0" : "1"; b.innerHTML = shown ? EYE_OFF : EYE_ON;
    }));
    const printBtn = box.querySelector("#crPrint"); if (printBtn) printBtn.addEventListener("click", () => printExtrato(cli, r));
    if (saldo > 0) {
      const val = box.querySelector("#crVal"), msg = box.querySelector("#crMsg"); box.querySelector("#crData").value = today();
      const modo = box.querySelector("#crModo"), ped = box.querySelector("#crPed"), info = box.querySelector("#crInfo");
      const cur = () => { if (modo.value === "pedido") { const c = abertas.find((x) => x.pedido_id === ped.value) || abertas[0]; return { saldo: Number(c.saldo), c: c }; } return { saldo: saldo, c: null }; };
      const upd = () => { box.querySelector("#crPedWrap").style.display = modo.value === "pedido" ? "" : "none"; const k = cur(); info.textContent = k.c ? "Pedido #" + k.c.numero + ": valor original " + money(k.c.valor) + " · já pago " + money(k.c.pago) + " · saldo " + money(k.c.saldo) : "Saldo total da cliente: " + money(saldo) + ". O valor abate das compras mais antigas e, se quitar uma, segue para a próxima."; };
      modo.addEventListener("change", upd); ped.addEventListener("change", upd); upd();
      box.querySelector("#crAll").addEventListener("click", () => { val.value = cur().saldo.toFixed(2).replace(".", ","); });
      box.querySelector("#crPay").addEventListener("click", async (ev) => {
        msg.className = "cl-msg cl-err";
        const v = parseBR(val.value);
        if (!(v > 0)) { msg.textContent = "Informe um valor maior que zero."; return; }
        const k = cur(); if (Math.round(v * 100) > Math.round(k.saldo * 100)) { msg.textContent = "Valor maior que o saldo " + (k.c ? "do pedido #" + k.c.numero : "devedor") + " (" + money(k.saldo) + ")."; return; }
        if (!confirm("Receber " + money(v) + " em " + box.querySelector("#crForma").value + " de " + cli.nome + (k.c ? ", abatendo do pedido #" + k.c.numero : ", abatendo das compras mais antigas") + "?")) return;
        ev.target.disabled = true;
        const { data: nid, error } = await supabaseClient.rpc("crediario_pagar", { p_cliente: cli.id, p_valor: v, p_forma: box.querySelector("#crForma").value, p_data: today(), p_obs: box.querySelector("#crObs").value, p_pedido: k.c ? k.c.pedido_id : null, p_token: token });
        if (error) { msg.textContent = "Erro: " + error.message; ev.target.disabled = false; return; }
        sess.cid !== cli.id && (sess = { cid: cli.id, list: [] }); sess.list.push({ id: nid, valor: v, forma: box.querySelector("#crForma").value, alvo: k.c ? "#" + k.c.numero : "compras mais antigas" });
        await render(box, cli, nid);
        askMore(cli);
      });
    }
  }

  const phoneOf = (cli) => { const f = document.getElementById("fcTel"); return String((f && f.value) || cli.telefone || "").replace(/\D/g, ""); };
  const nowF = (p) => dateF(p.data);
  function comprovanteText(cli, p) {
    const L = ["*Lafayette Modas*", "Comprovante de pagamento nº " + p.numero, "Data: " + dateF(p.data), "Cliente: " + cli.nome, ""];
    const d = p.distribuicao || [];
    L.push(d.length > 1 ? "Pedidos abatidos:" : "Pedido abatido:");
    d.forEach((x) => L.push("• Pedido #" + x.numero + ": " + money(x.valor)));
    L.push("", "Valor recebido: " + money(p.valor), "Forma de pagamento: " + p.forma);
    if (p.saldo_anterior != null) L.push("Saldo anterior: " + money(p.saldo_anterior), "Saldo restante: " + money(p.saldo_restante));
    L.push("", "Obrigada pela preferência!");
    return L.join("\n");
  }
  let sess = { cid: null, list: [] };
  function modal(html) {
    const old = document.getElementById("crMoreModal"); if (old) old.remove();
    const ov = document.createElement("div"); ov.id = "crMoreModal";
    ov.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px";
    ov.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:520px;width:100%;max-height:90vh;overflow:auto;padding:18px;border:1px solid #e8dcc8">' + html + "</div>";
    document.body.appendChild(ov); return ov;
  }
  function askMore(cli) {
    const tot = sess.list.reduce((a, x) => a + x.valor, 0);
    const ov = modal('<h3 style="margin:0 0 6px;color:#6b5a3e">Pagamento registrado</h3><div>Recebido agora: <strong>' + money(sess.list[sess.list.length - 1].valor) + '</strong> (' + esc(sess.list[sess.list.length - 1].alvo) + ')</div>' +
      '<div class="hint-text" style="margin:6px 0 12px">Total desta cliente nesta sessão: <strong>' + money(tot) + '</strong> em ' + sess.list.length + ' pagamento(s).</div>' +
      '<div style="font-weight:600;margin-bottom:10px">Deseja dar baixa em mais alguma venda?</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="primary" id="cmYes">Sim, outra venda</button><button type="button" class="secondary" id="cmNo">Não, finalizar e gerar relatório</button></div>');
    ov.querySelector("#cmYes").addEventListener("click", () => { ov.remove(); const f = document.getElementById("crVal"); if (f) { f.scrollIntoView({ block: "center" }); f.focus(); } });
    ov.querySelector("#cmNo").addEventListener("click", () => finishReport(cli));
  }
  async function finishReport(cli) {
    const ov = document.getElementById("crMoreModal"); if (ov) ov.querySelector("div").innerHTML = '<span class="hint-text">Gerando relatório...</span>';
    const { data: r, error } = await supabaseClient.rpc("crediario_resumo", { p_cliente: cli.id });
    if (error) { modal('<span class="cl-err">Erro: ' + esc(error.message) + "</span>"); return; }
    const L = ["*Lafayette Modas*", "Relatório de pagamentos", "Data: " + dateF(today()), "Cliente: " + cli.nome, "", "*Pagamentos recebidos:*"];
    let tot = 0;
    sess.list.forEach((s) => { tot += s.valor; const p = (r.pagamentos || []).find((x) => x.id === s.id); const d = (p && p.distribuicao) || [];
      if (d.length) d.forEach((x) => L.push("• Pedido #" + x.numero + ": " + money(x.valor) + " (" + s.forma + ")")); else L.push("• " + s.alvo + ": " + money(s.valor) + " (" + s.forma + ")"); });
    L.push("", "Total pago agora: " + money(tot), "*Saldo devedor: " + money(r.saldo) + "*", "", "Obrigada pela preferência!");
    const text = L.join("\n");
    const m = modal('<h3 style="margin:0 0 8px;color:#6b5a3e">Relatório de pagamentos</h3><textarea readonly style="width:100%;box-sizing:border-box;min-height:220px;border:1px solid #e6d9c0;border-radius:8px;padding:8px;font:inherit">' + esc(text) + '</textarea>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button type="button" class="primary" id="cmWa">Enviar pelo WhatsApp</button><button type="button" class="secondary" id="cmX">Fechar</button><span id="cmMsg" class="cl-msg"></span></div>');
    m.querySelector("#cmX").addEventListener("click", () => { sess = { cid: null, list: [] }; m.remove(); });
    m.querySelector("#cmWa").addEventListener("click", () => {
      let ph = phoneOf(cli);
      if (ph.length < 10) { m.querySelector("#cmMsg").textContent = "Cliente sem telefone válido cadastrado."; return; }
      if (!/^55/.test(ph) || ph.length < 12) ph = "55" + ph;
      window.open("https://wa.me/" + ph + "?text=" + encodeURIComponent(text), "_blank");
      sess = { cid: null, list: [] };
    });
  }
  // ---------- promissoria 10 x 18 cm (2 vias) ----------
  const pad2 = (x) => String(x).padStart(2, "0");
  async function promissoria(cli, c, n0, v0, pays) {
    const { data: sv, error } = await supabaseClient.from("pedido_promissoria").select("primeiro_venc, parcelas, parcela_valor, entrada_valor, entrada_data").eq("pedido_id", c.pedido_id).maybeSingle();
    if (error) { alert("Erro: " + error.message); return; }
    if (sv) {
      const ent = Number(sv.entrada_valor) || 0, n = sv.parcelas;
      promView(cli, c, { first: String(sv.primeiro_venc).slice(0, 10), n: n, v: sv.parcela_valor != null ? Number(sv.parcela_valor) : (Number(c.valor) - ent) / n, ent: ent, entD: sv.entrada_data ? String(sv.entrada_data).slice(0, 10) : null, pays: pays || [] });
      return;
    }
    promEdit(cli, c, n0, v0, null, pays || []);
  }
  // parcelas dividem (total - entrada); a ultima absorve a diferenca. Pagamentos NAO alteram as parcelas: so abatem o total.
  function promPlan(c, n, unitC, entC) {
    const fin = Math.round(Number(c.valor) * 100) - entC, vals = [];
    for (let i = 0; i < n; i++) vals.push(i === n - 1 ? fin - unitC * (n - 1) : unitC);
    return vals;
  }
  function promRows(c, s) {
    const fp = s.first.split("-").map(Number), vals = promPlan(c, s.n, Math.round(s.v * 100), Math.round((s.ent || 0) * 100)), rows = [];
    for (let i = 0; i < s.n; i++) {
      let mo = fp[1] - 1 + i, yy = fp[0] + Math.floor(mo / 12); mo = mo % 12;
      const last = new Date(yy, mo + 1, 0).getDate(), dd = Math.min(fp[2], last);
      rows.push({ d: pad2(dd) + "/" + pad2(mo + 1) + "/" + yy, i: i + 1, v: vals[i] / 100 });
    }
    return rows;
  }
  function promExtra(c, s) {
    const pays = s.pays || [], pago = pays.reduce((a, x) => a + Number(x.v || 0), 0), ent = s.ent || 0;
    return { ent: ent > 0 ? { d: dateF(s.entD || c.data), v: ent } : null, pays: pays, pago: pago, saldo: Math.round((Number(c.valor) - ent - pago) * 100) / 100 };
  }
  function promEdit(cli, c, n0, v0, cur, pays) {
    const old = document.getElementById("crPromModal"); if (old) old.remove();
    const dt0 = String(c.data).slice(0, 10).split("-").map(Number);
    let y1 = dt0[0], m1 = dt0[1] + 1; if (m1 > 12) { m1 = 1; y1++; }
    const first0 = cur ? cur.first : y1 + "-" + pad2(m1) + "-10", nIni = cur ? cur.n : n0, vIni = cur ? cur.v : v0, entIni = cur ? (cur.ent || 0) : 0, entD0 = cur && cur.entD ? cur.entD : String(c.data).slice(0, 10);
    const ov = document.createElement("div"); ov.id = "crPromModal";
    ov.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px";
    ov.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:440px;width:100%;padding:18px;border:1px solid #e8dcc8"><h3 style="margin:0 0 8px;color:#6b5a3e">Promissória #' + esc(c.numero) + '</h3><div class="hint-text" style="margin:0 0 10px">' + esc(cli.nome) + " · compra de " + dateF(c.data) + " · " + money(c.valor) + '</div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap"><div class="field" style="flex:1 1 130px;margin:0"><label>Entrada (R$)</label><input type="text" inputmode="decimal" id="pmEnt" placeholder="0,00" value="' + (entIni > 0 ? entIni.toFixed(2).replace(".", ",") : "") + '"></div><div class="field" style="flex:1 1 140px;margin:0"><label>Data da entrada</label><input type="date" id="pmEntD" value="' + entD0 + '"></div></div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px"><div class="field" style="flex:1 1 150px;margin:0"><label>Vencimento da 1ª parcela</label><input type="date" id="pmFirst" value="' + first0 + '"></div><div class="field" style="flex:1 1 90px;margin:0"><label>Parcelas</label><input type="number" min="1" max="24" id="pmN" value="' + nIni + '"></div></div>' +
      '<div id="pmInfo" class="hint-text" style="margin:8px 0 4px"></div><div class="hint-text" style="margin:0 0 12px">As parcelas são só o combinado. Os pagamentos, de qualquer valor, abatem do total.</div><div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="secondary" id="pmX">Cancelar</button><button type="button" class="primary" id="pmGo">Salvar e abrir</button></div></div>';
    document.body.appendChild(ov);
    const q = (id) => ov.querySelector("#" + id);
    const calc = () => {
      const n = Math.max(1, Math.min(24, parseInt(q("pmN").value, 10) || 1)), entV = parseBR(q("pmEnt").value), ent = entV > 0 ? entV : 0, entC = Math.round(ent * 100), tot = Math.round(Number(c.valor) * 100);
      const u = (n === nIni && vIni > 0 && Math.abs(ent - entIni) < 0.005) ? Math.round(vIni * 100) : Math.round((tot - entC) / n);
      return { n: n, ent: ent, entC: entC, u: u, bad: entC > tot };
    };
    const info = () => { const x = calc(); if (x.bad) { q("pmInfo").textContent = "A entrada não pode ser maior que o total."; return; } const vals = promPlan(c, x.n, x.u, x.entC); q("pmInfo").textContent = (x.ent > 0 ? "Entrada " + money(x.ent) + " + " : "") + x.n + "x de " + money(x.u / 100) + (vals[x.n - 1] !== x.u ? " (última " + money(vals[x.n - 1] / 100) + ")" : ""); };
    q("pmN").addEventListener("input", info); q("pmEnt").addEventListener("input", info); info();
    q("pmX").addEventListener("click", () => ov.remove());
    ov.addEventListener("click", (e) => { if (e.target === ov) ov.remove(); });
    q("pmGo").addEventListener("click", async (ev) => {
      const f = q("pmFirst").value; if (!f) { alert("Informe o vencimento da 1ª parcela."); return; }
      const x = calc(); if (x.bad) { alert("A entrada não pode ser maior que o total."); return; }
      const ed = q("pmEntD").value || String(c.data).slice(0, 10); ev.target.disabled = true;
      const { error } = await supabaseClient.rpc("pedido_promissoria_salvar", { p_pedido: c.pedido_id, p_primeiro: f, p_parcelas: x.n, p_valor: x.u / 100, p_entrada: x.ent, p_entrada_data: x.ent > 0 ? ed : null });
      if (error) { alert("Erro ao salvar: " + error.message); ev.target.disabled = false; return; }
      ov.remove(); promView(cli, c, { first: f, n: x.n, v: x.u / 100, ent: x.ent, entD: x.ent > 0 ? ed : null, pays: pays || [] });
    });
  }
  function promView(cli, c, s) {
    const old = document.getElementById("crPromModal"); if (old) old.remove();
    const rows = promRows(c, s), ex = promExtra(c, s), f2 = (x) => Number(x).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const plan = { n: s.n, unit: Math.round(s.v * 100), ent: ex.ent, pays: ex.pays, pago: ex.pago, saldo: ex.saldo };
    const ov = document.createElement("div"); ov.id = "crPromModal";
    ov.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px";
    ov.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:480px;width:100%;max-height:92vh;overflow:auto;padding:18px;border:1px solid #e8dcc8"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0;color:#6b5a3e">Promissória #' + esc(c.numero) + '</h3><button type="button" class="secondary" id="pvX">Fechar</button></div>' +
      '<div class="hint-text" style="margin:6px 0 10px">' + esc(cli.nome) + " · compra de " + dateF(c.data) + " · total " + money(c.valor) + '</div>' +
      '<table style="width:100%;min-width:0;border-collapse:collapse;font-size:.9rem"><thead><tr><th style="text-align:left">Vencimento</th><th>Parc.</th><th style="text-align:right">Valor</th></tr></thead><tbody>' +
      (ex.ent ? '<tr style="border-top:1px solid #efe6d3;background:#f6f1e6"><td style="padding:5px 0">' + ex.ent.d + '</td><td style="text-align:center">Entrada</td><td style="text-align:right">' + f2(ex.ent.v) + "</td></tr>" : "") +
      rows.map((r) => '<tr style="border-top:1px solid #efe6d3"><td style="padding:5px 0">' + r.d + '</td><td style="text-align:center">' + r.i + '</td><td style="text-align:right">' + f2(r.v) + "</td></tr>").join("") + '</tbody></table>' +
      '<h4 style="margin:14px 0 4px;color:#6b5a3e">Pagamentos recebidos</h4>' +
      (ex.pays.length ? '<table style="width:100%;min-width:0;border-collapse:collapse;font-size:.9rem"><tbody>' + ex.pays.map((p) => '<tr style="border-top:1px solid #efe6d3"><td style="padding:4px 0">' + dateF(p.d) + '</td><td>' + esc(p.f || "") + '</td><td style="text-align:right;font-weight:600;color:#1c6b2c">' + f2(p.v) + "</td></tr>").join("") + "</tbody></table>" : '<div class="hint-text" style="margin:0">Nenhum pagamento registrado.</div>') +
      '<div style="margin:10px 0 2px;border-top:2px solid #e8dcc8;padding-top:8px"><div style="display:flex;justify-content:space-between"><span class="hint-text" style="margin:0">Total</span><span>' + money(c.valor) + '</span></div>' +
      (ex.ent ? '<div style="display:flex;justify-content:space-between"><span class="hint-text" style="margin:0">Entrada</span><span>- ' + money(ex.ent.v) + '</span></div>' : "") +
      '<div style="display:flex;justify-content:space-between"><span class="hint-text" style="margin:0">Pagamentos</span><span>- ' + money(ex.pago) + '</span></div><div style="display:flex;justify-content:space-between;font-size:1.05rem"><strong>Saldo devedor</strong><strong style="color:' + (ex.saldo > 0 ? "#b3452f" : "#1c6b2c") + '">' + money(ex.saldo) + '</strong></div></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button type="button" class="primary" id="pvPrint">Imprimir (2 vias na folha)</button><button type="button" id="pvWa" disabled style="background:#25D366;color:#fff;border:0;border-radius:999px;padding:10px 18px;font-weight:700;cursor:pointer;opacity:.7">Preparando PDF...</button><button type="button" class="secondary" id="pvDl" disabled>Baixar PDF</button><button type="button" class="secondary" id="pvDir" title="Escolher a pasta onde o PDF é salvo ao imprimir">Pasta de impressão</button><button type="button" class="secondary" id="pvEdit">Alterar entrada / vencimento</button></div><div id="pvMsg" class="cl-msg" style="margin-top:6px"></div></div>';
    document.body.appendChild(ov);
    const q = (id) => ov.querySelector("#" + id);
    q("pvX").addEventListener("click", () => ov.remove());
    ov.addEventListener("click", (e) => { if (e.target === ov) ov.remove(); });
    q("pvDir").addEventListener("click", async () => { const m = q("pvMsg"); m.className = "cl-msg"; try { const d = await promDir(true); m.textContent = d ? "Pasta escolhida: " + d.name : ""; } catch (e) { if (!e || e.name !== "AbortError") { m.className = "cl-msg cl-err"; m.textContent = "Não foi possível escolher a pasta: " + ((e && e.message) || e); } } });
    q("pvEdit").addEventListener("click", () => promEdit(cli, c, s.n, s.v, s, s.pays));
    let file = null, fileAll = null;
    q("pvPrint").addEventListener("click", async () => {
      const m = q("pvMsg"); m.className = "cl-msg"; let dir = null;
      const helper = await promPing();
      if (!helper) {
        if (window.showDirectoryPicker) { try { dir = await promDir(false); } catch (e) { if (!e || e.name !== "AbortError") { m.className = "cl-msg cl-err"; m.textContent = "Pasta indisponível: " + ((e && e.message) || e); } } }
        else m.textContent = "Programa de salvamento não está ativo neste computador.";
      }
      printPromissoria(cli, c, plan, rows);
      if (!helper && !dir) return;
      for (let i = 0; i < 40 && !fileAll; i++) await new Promise((r) => setTimeout(r, 300));
      if (!fileAll) return;
      const nome = ("Promissoria " + c.numero + " - " + String(cli.nome || "").toUpperCase()).replace(/[\\\\/:*?"<>|]/g, " ").replace(/\\s+/g, " ").trim() + ".pdf";
      try {
        if (helper) {
          const rs = await fetch(PROM_HELPER + "/salvar", { method: "POST", headers: { "X-Nome": encodeURIComponent(nome), "Content-Type": "application/pdf" }, body: fileAll });
          if (!rs.ok) throw new Error("o programa respondeu " + rs.status);
          m.className = "cl-msg"; m.textContent = "PDF salvo em IMPRESSÃO CREDIARIO: " + nome;
        } else {
          const fh = await dir.getFileHandle(nome, { create: true }), wr = await fh.createWritable(); await wr.write(fileAll); await wr.close();
          m.className = "cl-msg"; m.textContent = "PDF salvo na pasta " + dir.name + ": " + nome;
        }
      } catch (e) { m.className = "cl-msg cl-err"; m.textContent = "Não foi possível salvar: " + ((e && e.message) || e); }
    });
    promPdf(cli, c, plan, rows, "cliente").then((blob) => {
      file = new File([blob], "promissoria-" + c.numero + "-cliente.pdf", { type: "application/pdf" });
      const w = q("pvWa"); if (!w) return;
      w.disabled = false; w.style.opacity = "1"; w.textContent = "Enviar WhatsApp (PDF cliente)";
    }).catch((e) => { const m = q("pvMsg"); if (m) { m.className = "cl-msg cl-err"; m.textContent = "Não foi possível gerar o PDF: " + ((e && e.message) || e); } });
    promPdf(cli, c, plan, rows).then((blob) => { fileAll = new File([blob], "promissoria-" + c.numero + "-2vias.pdf", { type: "application/pdf" }); const d = q("pvDl"); if (d) d.disabled = false; }).catch(() => { });
    const download = (fl) => { fl = fl || file; const u = URL.createObjectURL(fl), a = document.createElement("a"); a.href = u; a.download = fl.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); };
    q("pvDl").addEventListener("click", () => { if (fileAll) download(fileAll); });
    q("pvWa").addEventListener("click", async () => {
      if (!file) return; const msg = q("pvMsg"); msg.className = "cl-msg";
      const txt = "*Lafayette Modas*\nPromissória nº " + c.numero + " - " + cli.nome + "\nSegue a sua via da promissória. Saldo devedor: " + money(ex.saldo) + ".";
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], text: txt }); msg.textContent = "Escolha o contato no WhatsApp."; } catch (e) { if (!e || e.name !== "AbortError") { msg.className = "cl-msg cl-err"; msg.textContent = "Erro ao compartilhar: " + ((e && e.message) || e); } }
        return;
      }
      let ph = phoneOf(cli);
      download(file);
      if (ph.length >= 10) { if (!/^55/.test(ph) || ph.length < 12) ph = "55" + ph; window.open("https://wa.me/" + ph + "?text=" + encodeURIComponent(txt), "_blank"); }
      msg.textContent = "O PDF foi baixado. No WhatsApp, anexe o arquivo " + file.name + " na conversa.";
    });
  }

  // logo preto (sem depender de filtro CSS) + css/html do documento
  let logoBlack = null;
  function loadLogoBlack() {
    if (logoBlack) return logoBlack;
    logoBlack = new Promise((res) => {
      const im = new Image(); im.crossOrigin = "anonymous";
      im.onload = () => { try { const cv = document.createElement("canvas"); cv.width = im.naturalWidth; cv.height = im.naturalHeight; const cx = cv.getContext("2d"); cx.drawImage(im, 0, 0); cx.globalCompositeOperation = "source-in"; cx.fillStyle = "#000"; cx.fillRect(0, 0, cv.width, cv.height); res(cv.toDataURL("image/png")); } catch (e) { res(im.src); } };
      im.onerror = () => res(""); im.src = new URL("img/logo.png", location.href).href;
    });
    return logoBlack;
  }
  function promCss(P) {
    return P + '*{box-sizing:border-box}' + P + '.sheet{width:200mm;height:180mm;display:flex;background:#fff;color:#000;font-family:Arial,Helvetica,sans-serif}' +
      P + '.pg{width:100mm;height:180mm;padding:5mm 5mm 4mm;overflow:hidden;font-size:9.5pt;position:relative;background:#fff}' + P + '.pg+.pg{border-left:.3mm dashed #888}' + P + '.sheet.cli{width:100mm}' +
      P + '.logo{display:block;width:52mm;margin:0 auto 3mm}' + P + '.cmp{font-size:10pt;margin:3mm 0 1mm}' + P + '.cpf{display:flex;justify-content:space-between;font-size:10pt;margin-bottom:1mm}' +
      P + 'hr{border:0;border-top:.5mm solid #000;margin:1.5mm 0}' + P + '.r2{display:flex;justify-content:space-between;margin:2.5mm 0 1.5mm;font-size:10pt}' + P + '.ln{margin:1.5mm 0;font-size:10pt}' + P + '.txt{margin:2mm 0 4mm;font-size:10pt;line-height:1.3}' +
      P + '.ass{font-weight:700;font-size:12pt;border-bottom:.5mm solid #000;padding:6mm 0 .5mm;margin-bottom:3mm}' + P + 'table{width:100%;min-width:0;border-collapse:collapse;font-size:9.5pt}' + P + 'th{text-align:left;padding:1mm 2mm 1mm 0;font-size:10pt;font-weight:700;background:none;color:#000;border:0;text-transform:none;letter-spacing:normal;white-space:nowrap}' + P + 'td{padding:1.3mm 2mm 1.3mm 0;border:0;color:#000;letter-spacing:normal}' +
      P + '.obs{margin:4mm 0 2mm;font-size:10pt}' + P + '.ft{text-align:center;font-size:8.5pt;line-height:1.35;position:absolute;left:5mm;right:5mm;bottom:4mm}' +
      P + '.sum{margin-top:3mm;font-size:9pt;line-height:1.4}' + P + '.dense{font-size:8pt}' + P + '.dense td{padding:.4mm 0;font-size:8pt}' + P + '.dense .ass{padding-top:2mm}';
  }
  function promPages(cli, c, p, rows, logo, only) {
    const f2 = (x) => Number(x).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const cpfEl = document.getElementById("fcCpf"), cpf = (cpfEl && cpfEl.value) || cli.cpf || "", dense = rows.length + (p.ent ? 1 : 0) > 11 ? " dense" : "";
    const pays = p.pays || [], shown = pays.slice(-4);
    const page = (via) => '<div class="pg' + dense + '">' + (logo ? '<img class="logo" src="' + logo + '" alt="Lafayette Moda Feminina">' : "") +
      '<div class="cmp"><b>Comprador:</b> ' + esc(String(cli.nome || "").toUpperCase()) + '</div><div class="cpf"><span><b>CPF:</b> ' + esc(cpf) + '</span><span>' + via + '</span></div><hr>' +
      '<div class="r2"><span><b>Promissória:</b> ' + esc(c.numero) + '</span><span><b>Parc:</b> ' + p.n + ' <b>de</b> ' + f2(p.unit / 100) + '</span></div>' +
      '<div class="ln"><b>Data da Compra:</b> ' + dateF(c.data) + '</div><div class="ln"><b>Valor Compra:</b> ' + f2(c.valor) + (p.ent ? '&nbsp;&nbsp;<b>Entrada:</b> ' + f2(p.ent.v) : "") + '</div><div class="ln"><b>Loja:</b> Hevelin Zimmermann de Aguiar</div><hr>' +
      '<div class="txt">Reconheço a dívida que pagarei nas datas discriminadas e declaro que resido no endereço</div>' +
      '<div class="ass">Assinatura:</div><table><tr><th>Data Vencimento</th><th>Parcela</th><th>Valor</th></tr>' +
      (p.ent ? "<tr><td>" + p.ent.d + "</td><td>Entrada</td><td>" + f2(p.ent.v) + "</td></tr>" : "") +
      rows.map((r) => "<tr><td>" + r.d + "</td><td>" + r.i + "</td><td>" + f2(r.v) + "</td></tr>").join("") + '</table>' +
      '<div class="sum"><b>Pagamentos:</b> ' + (shown.length ? shown.map((x) => dateF(x.d).slice(0, 5) + " R$ " + f2(x.v)).join(" · ") + (pays.length > shown.length ? " (+" + (pays.length - shown.length) + " anteriores)" : "") : "—") + '<br><b>Pago:</b> R$ ' + f2((p.pago || 0) + (p.ent ? p.ent.v : 0)) + ' &nbsp; <b>Saldo:</b> R$ ' + f2(p.saldo != null ? p.saldo : c.saldo) + '</div>' +
      '<div class="ft">email: lafayettemodas@gmail.com<br>Av. Presidente Kennedy - 698 - loja 25 - Campinas - SC<br>(48) - 3241-1291</div></div>';
    return only ? '<div class="sheet cli">' + page("Via do Cliente") + "</div>" : '<div class="sheet">' + page("Via do Cliente") + page("Via da Loja") + "</div>";
  }
  function loadScript(src) {
    return new Promise((res, rej) => { if (document.querySelector('script[src="' + src + '"]')) { res(); return; } const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("falha ao carregar " + src)); document.head.appendChild(s); });
  }
  async function promPdf(cli, c, p, rows, only) {
    await loadScript("https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js");
    await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js");
    const logo = await loadLogoBlack();
    const host = document.createElement("div"); host.id = "promCap";
    host.style.cssText = "position:fixed;left:-10000px;top:0;background:#fff;width:" + (only ? "100mm" : "200mm") + ";height:180mm";
    host.innerHTML = "<style>" + promCss("#promCap ") + "</style>" + promPages(cli, c, p, rows, logo, only);
    document.body.appendChild(host);
    try {
      await Promise.all([...host.querySelectorAll("img")].map((im) => im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; })));
      const canvas = await window.html2canvas(host, { scale: 2.5, backgroundColor: "#ffffff", useCORS: true, logging: false });
      const pdf = only ? new window.jspdf.jsPDF({ orientation: "portrait", unit: "mm", format: [100, 180] }) : new window.jspdf.jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      if (only) pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, 100, 180); else pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", (297 - 200) / 2, (210 - 180) / 2, 200, 180);
      return pdf.output("blob");
    } finally { host.remove(); }
  }
  // pasta de impressao (File System Access API; guarda a escolha neste navegador)
  const PROM_HELPER = "http://127.0.0.1:8765";
  async function promPing() { try { const ac = new AbortController(), t = setTimeout(() => ac.abort(), 1200); const rs = await fetch(PROM_HELPER + "/", { signal: ac.signal }); clearTimeout(t); return rs.ok; } catch (e) { return false; } }
  const dbOpen = () => new Promise((res, rej) => { const q = indexedDB.open("lafayette_prom", 1); q.onupgradeneeded = () => q.result.createObjectStore("h"); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  const dbGet = async () => { const db = await dbOpen(); return new Promise((res) => { const t = db.transaction("h").objectStore("h").get("dir"); t.onsuccess = () => res(t.result || null); t.onerror = () => res(null); }); };
  const dbSet = async (h) => { const db = await dbOpen(); return new Promise((res) => { const t = db.transaction("h", "readwrite"); t.objectStore("h").put(h, "dir"); t.oncomplete = () => res(); t.onerror = () => res(); }); };
  async function promDir(forcePick) {
    let h = forcePick ? null : await dbGet();
    if (h) { let p = await h.queryPermission({ mode: "readwrite" }); if (p !== "granted") p = await h.requestPermission({ mode: "readwrite" }); if (p === "granted") return h; }
    h = await window.showDirectoryPicker({ id: "crediario-impressao", mode: "readwrite", startIn: "documents" });
    await dbSet(h); return h;
  }
  async function printPromissoria(cli, c, p, rows) {
    const logo = await loadLogoBlack();
    const html = '<!doctype html><html><head><meta charset="utf-8"><title>Promissória ' + esc(c.numero) + '</title><style>@page{size:A4 landscape;margin:0}body{margin:0;background:#fff}.wrap{padding-top:15mm;display:flex;justify-content:center}' + promCss("") + '</style></head><body><div class="wrap">' + promPages(cli, c, p, rows, logo) + '</div></body></html>';
    const old = document.getElementById("promPrintFrame"); if (old) old.remove();
    const f = document.createElement("iframe"); f.id = "promPrintFrame"; f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    f.onload = () => { setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { /* noop */ } }, 400); };
    f.srcdoc = html; document.body.appendChild(f);
  }

  function sendWa(cli, p) {
    if (!p) return;
    let ph = phoneOf(cli);
    if (ph.length < 10) { alert("Esta cliente não tem telefone cadastrado válido. Preencha o telefone em Dados cadastrais e salve."); return; }
    if (!/^55/.test(ph) || ph.length < 12) ph = "55" + ph;
    window.open("https://wa.me/" + ph + "?text=" + encodeURIComponent(comprovanteText(cli, p)), "_blank");
  }
  function printComprovante(cli, p) {
    if (!p) return;
    const w = window.open("", "_blank"); if (!w) { alert("Permita pop-ups para gerar o PDF."); return; }
    const d = p.distribuicao || [];
    w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Comprovante ' + p.numero + '</title><style>body{font-family:Arial,sans-serif;margin:28px;color:#222;max-width:560px}h1{font-size:22px;margin:0}h2{font-size:15px;margin:16px 0 6px}table{width:100%;border-collapse:collapse;margin:6px 0}td,th{border-bottom:1px solid #ccc;padding:6px;text-align:left}.r{text-align:right}.big{font-size:20px;font-weight:700}.box{border:1px solid #bbb;border-radius:8px;padding:12px;margin-top:14px}@media print{button{display:none}}</style></head><body>' +
      "<h1>Lafayette Modas</h1><div>Comprovante de pagamento nº <strong>" + p.numero + "</strong></div><div>Data: " + dateF(p.data) + "</div>" +
      "<p><strong>Cliente:</strong> " + esc(cli.nome) + "</p>" +
      "<h2>Pedido(s) abatido(s)</h2><table><tr><th>Pedido</th><th class=\"r\">Valor abatido</th></tr>" + d.map((x) => "<tr><td>#" + x.numero + '</td><td class="r">' + money(x.valor) + "</td></tr>").join("") + "</table>" +
      '<div class="box"><div>Valor recebido: <span class="big">' + money(p.valor) + "</span></div><div>Forma de pagamento: " + esc(p.forma) + "</div>" +
      (p.saldo_anterior != null ? "<div>Saldo anterior: " + money(p.saldo_anterior) + "</div><div>Saldo restante: <strong>" + money(p.saldo_restante) + "</strong></div>" : "") + "</div>" +
      '<p style="margin-top:18px">Obrigada pela preferência!</p><p><button onclick="window.print()">Imprimir / Salvar PDF</button></p></body></html>');
    w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch (e) { /* noop */ } }, 400);
  }

  function sendWaExtrato(cli, r) {
    let ph = phoneOf(cli);
    if (ph.length < 10) { alert("Esta cliente não tem telefone cadastrado válido. Preencha o telefone em Dados cadastrais e salve."); return; }
    if (!/^55/.test(ph) || ph.length < 12) ph = "55" + ph;
    const L = ["*Lafayette Modas*", "Extrato de Crediário - " + new Date().toLocaleDateString("pt-BR"), "Cliente: " + cli.nome, "", "*Compras no crediário:*"];
    if (!r.compras.length) L.push("Nenhuma compra.");
    r.compras.forEach((c) => L.push("• Pedido #" + c.numero + " (" + dateF(c.data) + "): " + money(c.valor) + " - abatido " + money(c.pago) + " - saldo " + money(c.saldo) + " - " + c.situacao));
    L.push("", "*Pagamentos recebidos:*");
    if (!r.pagamentos.length) L.push("Nenhum pagamento.");
    r.pagamentos.slice().reverse().forEach((p) => L.push("• " + dateF(p.data) + ": " + money(p.valor) + " (" + p.forma + ")"));
    L.push("", "Total em compras: " + money(r.total_compras), "Total pago: " + money(r.total_pago), "*Saldo atual: " + money(r.saldo) + " - " + r.status + "*");
    window.open("https://wa.me/" + ph + "?text=" + encodeURIComponent(L.join("\n")), "_blank");
  }

  function printExtrato(cli, r) {
    const w = window.open("", "_blank"); if (!w) { alert("Permita pop-ups para imprimir."); return; }
    const now = new Date().toLocaleString("pt-BR");
    w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Extrato de Crediário</title><style>body{font-family:Arial,sans-serif;margin:24px;color:#222;font-size:13px}h1{font-size:20px;margin:0}h2{font-size:15px;margin:18px 0 6px}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #ccc;padding:5px 6px;text-align:left}th{background:#f2f2f2}.r{text-align:right}.tot{margin-top:16px;font-size:15px}@media print{button{display:none}}</style></head><body>' +
      "<h1>Lafayette Modas</h1><div>Extrato de Crediário · emitido em " + esc(now) + "</div>" +
      "<p><strong>Cliente:</strong> " + esc(cli.nome) + (cli.telefone ? " · " + esc(cli.telefone) : "") + "</p>" +
      "<h2>Compras</h2><table><tr><th>Pedido</th><th>Data</th><th class=\"r\">Valor</th><th class=\"r\">Abatido</th><th class=\"r\">Saldo</th><th>Situação</th></tr>" +
      (r.compras.length ? r.compras.map((c) => "<tr><td>#" + c.numero + "</td><td>" + dateF(c.data) + '</td><td class="r">' + money(c.valor) + '</td><td class="r">' + money(c.pago) + '</td><td class="r">' + money(c.saldo) + "</td><td>" + esc(c.situacao) + "</td></tr>").join("") : '<tr><td colspan="6">Nenhuma compra.</td></tr>') + "</table>" +
      "<h2>Pagamentos</h2><table><tr><th>Data</th><th class=\"r\">Valor</th><th>Forma</th><th>Abatido de</th><th>Obs.</th></tr>" +
      (r.pagamentos.length ? r.pagamentos.slice().reverse().map((p) => "<tr><td>" + dateF(p.data) + '</td><td class="r">' + money(p.valor) + "</td><td>" + esc(p.forma) + "</td><td>" + dist(p) + "</td><td>" + esc(p.obs || "") + "</td></tr>").join("") : '<tr><td colspan="5">Nenhum pagamento.</td></tr>') + "</table>" +
      '<div class="tot">Total em compras: <strong>' + money(r.total_compras) + "</strong> · Total pago: <strong>" + money(r.total_pago) + "</strong><br>Saldo atual: <strong>" + money(r.saldo) + "</strong> · Situação: <strong>" + esc(r.status) + "</strong></div>" +
      '<p><button onclick="window.print()">Imprimir</button></p></body></html>');
    w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch (e) { /* noop */ } }, 400);
  }

  async function badges(box) {
    const { data, error } = await supabaseClient.rpc("crediario_saldos");
    if (error || !data) return;
    const m = {}; data.forEach((d) => { m[d.cliente_id] = Number(d.saldo); });
    box.querySelectorAll(".cl-row").forEach((row) => {
      const s = m[row.dataset.id]; if (!(s > 0) || row.querySelector(".cr-tag")) return;
      const t = document.createElement("span"); t.className = "cr-tag"; t.style.cssText = "background:#fdecea;color:#b3452f;border-radius:999px;padding:2px 10px;font-size:.78rem;font-weight:700"; t.textContent = "Deve " + money(s);
      row.insertBefore(t, row.querySelector(".cl-msg"));
    });
  }

  window.crRender = render;
  window.crBadges = badges;
})();
