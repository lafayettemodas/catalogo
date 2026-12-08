// Carrega os produtos aos poucos (40 por vez) ao rolar: pagina enorme travava o iPhone ao dar zoom
let gridSentinelObs = null;
// Memoria no iPhone/Instagram: so mantem decodificadas as fotos perto da tela (evita o navegador recarregar a pagina ao dar zoom)
const BLANK_IMG = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const memGuard = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
  entries.forEach((en) => {
    en.target.querySelectorAll("img").forEach((im) => {
      if (en.isIntersecting) { if (im.dataset.full) { im.src = im.dataset.full; delete im.dataset.full; } }
      else if (im.getAttribute("src") && im.getAttribute("src") !== BLANK_IMG && im.getAttribute("src").indexOf("data:") !== 0) { if (im.dataset.lz) im.dataset.src = im.getAttribute("src"); else im.dataset.full = im.getAttribute("src"); im.src = BLANK_IMG; }
    });
  });
}, { rootMargin: "200px 0px" }) : null;
// Miniatura reduzida (900px de largura) para o card: a foto original (ate 900x1600) so abre no detalhe do produto.
function thumbUrl(url) { try { if (/^https?:\/\//.test(url) && false) return "https://wsrv.nl/?url=" + encodeURIComponent(url.replace(/^https?:\/\//, "")) + "&w=900&q=88&output=webp"; } catch (e) { } return url; }
function thumbAttrs(url) { const tu = thumbUrl(url), fb = tu !== url ? ' data-o="' + url + '" onerror="if(this.dataset.o){this.src=this.dataset.o;delete this.dataset.o}"' : ""; return memGuard ? 'src="' + BLANK_IMG + '" data-full="' + tu + '"' + fb : 'src="' + tu + '" loading="lazy"' + fb; }
// ============================================================
// Catálogo público - busca produtos no Supabase e renderiza a grid
// ============================================================

let allProducts = [];
let currentGallery = [];
let currentGalleryIndex = 0;
let currentProduct = null;
let OPT_MAP = {}; // caminho original -> caminho da foto otimizada (js/fotos-otimizadas.json)

document.getElementById("storeName").textContent = STORE_NAME;
document.getElementById("footerStoreName").textContent = STORE_NAME;
document.title = STORE_NAME + " — Catálogo";

// ---------- Instagram / endereço / telefone (cabeçalho) ----------
document.getElementById("instagramLink").href = INSTAGRAM_URL;
document.getElementById("instagramHandle").textContent = INSTAGRAM_HANDLE;

const addressLink = document.getElementById("addressLink");
addressLink.href = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(STORE_ADDRESS);
addressLink.textContent = STORE_ADDRESS;

function formatPhone(raw) {
  const digits = (raw || "").replace(/\D/g, "");
  const local = digits.startsWith("55") && digits.length > 11 ? digits.slice(2) : digits;
  const ddd = local.slice(0, 2);
  const rest = local.slice(2);
  if (rest.length === 9) return `(${ddd}) ${rest.slice(0, 5)}-${rest.slice(5)}`;
  if (rest.length === 8) return `(${ddd}) ${rest.slice(0, 4)}-${rest.slice(4)}`;
  return raw;
}

const phoneLink = document.getElementById("phoneLink");
phoneLink.href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(HEADER_WHATSAPP_MESSAGE)}`;
phoneLink.textContent = formatPhone(WHATSAPP_NUMBER);

// Registra o acesso (IP + horário) para o relatório de acessos no admin.
// Fire-and-forget: não bloqueia nem afeta a navegação do visitante.
fetch(`${SUPABASE_URL}/functions/v1/track-visit`, {
  method: "POST",
  headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
  body: "{}",
}).catch(() => {});

async function loadCategories() {
  const { data, error } = await supabaseClient
    .from("categories")
    .select("id, name")
    .order("name");

  if (error) {
    console.error("Erro ao carregar categorias:", error);
    return;
  }

  const select = document.getElementById("categoryFilter");
  data.forEach((cat) => {
    const opt = document.createElement("option");
    opt.value = cat.id;
    opt.textContent = cat.name;
    select.appendChild(opt);
  });
}

// O Supabase/PostgREST limita cada resposta a no máximo 1000 linhas por
// padrão. Com mais de 1000 produtos cadastrados, uma única consulta deixava
// os produtos mais antigos de fora do catálogo (invisíveis para os
// clientes). Por isso paginamos com .range() até trazer todas as linhas.
// Comparador da Ordem da Vitrine (ver colunas featured / vitrine_order em produtos).
function vitrineCompare(a, b) {
  if (!!a.featured !== !!b.featured) return a.featured ? -1 : 1;

  const aOrder = a.vitrine_order;
  const bOrder = b.vitrine_order;
  const aHas = aOrder !== null && aOrder !== undefined;
  const bHas = bOrder !== null && bOrder !== undefined;

  const bandOf = (v, has) => {
    if (!has) return 1; // automatico
    return v < 0 ? 0 : 2; // 0 = fixado inicio, 2 = fixado final
  };
  const aBand = bandOf(aOrder, aHas);
  const bBand = bandOf(bOrder, bHas);
  if (aBand !== bBand) return aBand - bBand;
  if (aBand === 1) return 0; // automatico: mantem ordem original (created_at desc)
  return aOrder - bOrder;
}

async function loadProducts() {
  try {
    const rm = await fetch("js/fotos-otimizadas.json?v=" + Math.floor(Date.now() / 600000));
    if (rm.ok) OPT_MAP = await rm.json();
  } catch (e) { /* sem mapa: usa fotos originais */ }
  const pageSize = 1000;
  let data = [];
  let from = 0;

  while (true) {
    const { data: page, error } = await supabaseClient
      .from("produtos")
      .select(`
        id, name, ref_loja, ref_fabrica, promocao, preco_promocao, description, price, sizes, colors, tamanhos_disponiveis, category_id, combine_com_id, featured, vitrine_order,
        product_images ( id, path, position )
      `)
      .eq("active", true)
      .eq("ocultar", false)
      .eq("esgotado", false)
      .order("created_at", { ascending: false })
      .range(from, from + pageSize - 1);

    if (error) {
      console.error("Erro ao carregar produtos:", error);
      document.getElementById("grid").innerHTML =
        '<p class="empty-state">Erro ao carregar produtos. Confira o js/config.js.</p>';
      return;
    }

    data = data.concat(page);
    if (page.length < pageSize) break;
    from += pageSize;
  }

  allProducts = data.map((p) => ({
    ...p,
    // mostra so os tamanhos com estoque (sem dado de estoque = mostra todos)
    sizes: (p.tamanhos_disponiveis == null || !(p.sizes || []).length) ? p.sizes : [...new Set(p.sizes.map((x) => String(x).trim()))].filter((x) => p.tamanhos_disponiveis.includes(x)),
    product_images: (p.product_images || [])
      .sort((a, b) => a.position - b.position)
      // as fotos ficam no GitHub Pages; o Supabase só guarda o caminho relativo
      .map((img) => ({ ...img, url: IMAGE_BASE_URL + (OPT_MAP[img.path] || img.path) })),
  }));

  // Ordem da Vitrine: destaque primeiro, depois fixados no inicio (mais
  // negativo = mais para frente), depois ordem automatica (mais novos
  // primeiro, ja vem assim da consulta acima), depois fixados no final
  // (mais positivo = mais para tras). Sort estavel preserva a ordem da
  // consulta (created_at desc) dentro da faixa automatica.
  allProducts.sort(vitrineCompare);

  populateSizeFilter(allProducts);
  renderGrid(allProducts);

  // Se o link tiver ?produto=<id> (compartilhado via botão de compartilhar),
  // abre o modal desse produto automaticamente.
  const sharedId = new URLSearchParams(location.search).get("produto");
  if (sharedId) {
    const shared = allProducts.find((p) => p.id === sharedId);
    if (shared) openModal(shared);
  }
}

// Ordem fixa dos tamanhos em letra; tamanhos não listados aqui aparecem
// depois, em ordem alfabética, mas ainda antes dos tamanhos numéricos.
const SIZE_LETTER_ORDER = ["PP", "P", "PM", "M", "MG", "G", "GG", "XG", "EG", "EGG", "UNICO", "ÚNICO"];

function sizeSortKey(size) {
  const normalized = size.trim().toUpperCase();
  if (/^\d+$/.test(normalized)) {
    return { group: 1, rank: parseInt(normalized, 10), text: normalized };
  }
  const idx = SIZE_LETTER_ORDER.indexOf(normalized);
  return { group: 0, rank: idx === -1 ? SIZE_LETTER_ORDER.length : idx, text: normalized };
}

function populateSizeFilter(products) {
  const sizes = new Set();
  products.forEach((p) => (p.sizes || []).forEach((s) => sizes.add(s)));
  const select = document.getElementById("sizeFilter");
  [...sizes]
    .sort((a, b) => {
      const ka = sizeSortKey(a);
      const kb = sizeSortKey(b);
      if (ka.group !== kb.group) return ka.group - kb.group;
      if (ka.rank !== kb.rank) return ka.rank - kb.rank;
      return ka.text.localeCompare(kb.text);
    })
    .forEach((size) => {
      const opt = document.createElement("option");
      opt.value = size;
      opt.textContent = size;
      select.appendChild(opt);
    });
}

function renderGrid(products) {
  const grid = document.getElementById("grid");
  if (memGuard) memGuard.disconnect();
  grid.innerHTML = "";

  if (products.length === 0) {
    grid.innerHTML = '<p class="empty-state">Nenhum produto encontrado.</p>';
    return;
  }

  const batchSize = 40; let shown = 0;
  if (gridSentinelObs) { gridSentinelObs.disconnect(); gridSentinelObs = null; }
  const sentinel = document.createElement("div"); sentinel.style.cssText = "grid-column:1/-1;height:1px";
  const addBatch = () => {
    sentinel.remove();
    const slice = products.slice(shown, shown + batchSize); shown += slice.length;
    slice.forEach((p) => {
    const card = document.createElement("div");
    card.className = "card";
    const firstImg = p.product_images[0]?.url || "";
    const photoCount = p.product_images.length;
    const useCardCarousel = photoCount > 1;
    const thumbHtml = useCardCarousel
      ? `<div class="thumb-track">${p.product_images.map((img, i) => i === 0 ? `<img class="thumb" ${thumbAttrs(img.url)} alt="${p.name}">` : `<img class="thumb" data-lz="1" data-src="${thumbUrl(img.url)}" data-o="${img.url}" onerror="if(this.dataset.o){this.src=this.dataset.o;delete this.dataset.o}" alt="${p.name}">`).join("")}</div>`
      : `<img class="thumb" ${thumbAttrs(firstImg)} alt="${p.name}">`;
    card.innerHTML = `
      <div class="thumb-wrap">
        ${thumbHtml}
        ${photoCount > 0 ? `<span class="photo-count">${photoCount} ${photoCount === 1 ? "foto" : "fotos"}</span>` : ""}
      </div>
      ${p.promocao ? `<span class="promo-badge">Promoção</span>` : ""}
      <div class="info">
        <div class="ref-row">
          <div class="ref">${p.ref_loja || ""}</div>
          <button type="button" class="share-btn" title="Compartilhar" aria-label="Compartilhar produto">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="18" cy="5" r="3"></circle>
              <circle cx="6" cy="12" r="3"></circle>
              <circle cx="18" cy="19" r="3"></circle>
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>
              <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>
            </svg>
          </button>
        </div>
        <h3>${p.name}</h3>
        <div class="price">${priceHTML(p)}</div>
        <div class="meta">${(p.sizes || []).join(", ")}</div>
      </div>
    `;
    card.addEventListener("click", () => openModal(p));
    card.querySelector(".share-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      shareProduct(p);
    });
    grid.appendChild(card);
    if (memGuard) memGuard.observe(card);
    if (useCardCarousel) initCardCarousel(card);
  });
    if (shown < products.length) { grid.appendChild(sentinel); requestAnimationFrame(() => { if (shown < products.length && sentinel.getBoundingClientRect().top < window.innerHeight + 1200) addBatch(); }); }
  };
  addBatch();
  if (shown < products.length && "IntersectionObserver" in window) { gridSentinelObs = new IntersectionObserver((es) => { if (es[0].isIntersecting && shown < products.length) addBatch(); }, { rootMargin: "1200px 0px" }); gridSentinelObs.observe(sentinel); }
}

// Ativa a rotacao automatica dos cards com mais de uma foto; pausa quando a aba
// do navegador fica em segundo plano (economiza recursos, evita timers inuteis).
const activeCardCarousels = new Set();

// So anima os cards que estao realmente visiveis (ou perto de ficar) na tela.
// Com centenas de produtos na grid, rodar os 400+ carrosseis ao mesmo tempo
// travava a pagina; agora cada card so liga o timer quando entra em cena.
const cardCarouselObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    const controls = entry.target.__carouselControls;
    if (!controls) return;
    controls.isVisible = entry.isIntersecting;
    
    if (entry.isIntersecting && !document.hidden) controls.start();
    else controls.stop();
  });
}, { threshold: 0.1, rootMargin: "200px 0px" });

document.addEventListener("visibilitychange", () => {
  activeCardCarousels.forEach((controls) => {
    if (document.hidden) controls.stop();
    else if (controls.isVisible) controls.start();
  });
});

function initCardCarousel(card) {
  const track = card.querySelector(".thumb-wrap .thumb-track");
  if (!track) return;
  const realImgs = Array.from(track.querySelectorAll(".thumb"));
  const realCount = realImgs.length;
  if (realCount <= 1) return;

  // Clona a primeira e a ultima foto nas pontas do track para permitir um
  // loop horizontal continuo (desliza sempre na mesma direcao, sem "salto"
  // visual ao voltar do ultimo para o primeiro slide).
  const firstClone = realImgs[0].cloneNode(true);
  const lastClone = realImgs[realCount - 1].cloneNode(true);
  firstClone.setAttribute("aria-hidden", "true");
  lastClone.setAttribute("aria-hidden", "true");
  track.appendChild(firstClone);
  track.insertBefore(lastClone, realImgs[0]);

  const total = realCount + 2;
  let current = 1; // posicao da primeira foto real (indice 0 = clone da ultima)
  let timer = null;
  let snapTimeout = null;
  // Pequena variacao no intervalo de cada card para eles nao "piscarem" todos
  // juntos na tela (evita picos de trabalho sincronizados no navegador).
  const period = 2800 + Math.floor(Math.random() * 600);

  function setPosition(index, animate) {
    track.style.transition = animate ? "transform 0.6s ease" : "none";
    track.style.transform = "translateX(-" + (index * 100) + "%)";
  }

  setPosition(current, false);
  track.offsetHeight;

  function afterTransitionSnap() {
    if (current === total - 1) {
      current = 1;
      setPosition(current, false);
      track.offsetHeight;
    } else if (current === 0) {
      current = realCount;
      setPosition(current, false);
      track.offsetHeight;
    }
  }

  function ensure(i) { const im = track.children[i]; if (im && im.dataset.src) { im.src = im.dataset.src; delete im.dataset.src; } }
    function goNext() {
    ensure(current + 1);
    current++;
    setPosition(current, true);
    clearTimeout(snapTimeout);
    snapTimeout = setTimeout(afterTransitionSnap, 650);
  }

  function start() {
    if (timer) return;
    timer = setInterval(goNext, period);
  }
  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
  }

  card.__carouselControls = { start, stop, isVisible: false };
  activeCardCarousels.add(card.__carouselControls);
  cardCarouselObserver.observe(card);
}

// Compartilha a imagem + link do produto (Web Share API, com fallback de copiar link).
function getShareUrl(product) {
  const url = new URL(location.href);
  url.search = "";
  url.searchParams.set("produto", product.id);
  return url.toString();
}

async function shareProduct(product) {
  const shareUrl = getShareUrl(product);
  const shareText = `${product.name} — ${formatPrice(effectivePrice(product))}`;
  const imgUrl = product.product_images[0]?.url;

  try {
    if (navigator.canShare && imgUrl) {
      const resp = await fetch(imgUrl);
      const blob = await resp.blob();
      const file = new File([blob], "produto.jpg", { type: blob.type || "image/jpeg" });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ title: product.name, text: shareText, url: shareUrl, files: [file] });
        return;
      }
    }
    if (navigator.share) {
      await navigator.share({ title: product.name, text: shareText, url: shareUrl });
      return;
    }
    await navigator.clipboard.writeText(shareUrl);
    alert("Link do produto copiado!");
  } catch (err) {
    if (err && err.name === "AbortError") return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      alert("Link do produto copiado!");
    } catch (e) {
      // silencioso
    }
  }
}

function formatPrice(price) {
  if (price == null) return "";
  return Number(price).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

// Se o produto está em promoção e tem valor promocional definido, mostra o
// preço original riscado e o valor promocional em destaque.
function priceHTML(p) {
  if (p.promocao && p.preco_promocao != null) {
    return `<span class="price-original">${formatPrice(p.price)}</span><span class="price-promo">${formatPrice(p.preco_promocao)}</span>`;
  }
  return formatPrice(p.price);
}

function effectivePrice(p) {
  return p.promocao && p.preco_promocao != null ? p.preco_promocao : p.price;
}

function applyFilters() {
  const search = document.getElementById("searchInput").value.trim().toLowerCase();
  const category = document.getElementById("categoryFilter").value;
  const size = document.getElementById("sizeFilter").value;
  const promo = document.getElementById("promoFilter").value;

  const filtered = allProducts.filter((p) => {
    const matchesSearch =
      !search ||
      p.name.toLowerCase().includes(search) ||
      (p.ref_loja || "").toLowerCase().includes(search) ||
      (p.ref_fabrica || "").toLowerCase().includes(search);
    const matchesCategory = !category || p.category_id === category;
    const matchesSize = !size || (p.sizes || []).includes(size);
    const matchesPromo = !promo || p.promocao === true;
    return matchesSearch && matchesCategory && matchesSize && matchesPromo;
  });

  renderGrid(filtered);
}

document.getElementById("searchInput").addEventListener("input", applyFilters);
document.getElementById("categoryFilter").addEventListener("change", applyFilters);
document.getElementById("sizeFilter").addEventListener("change", applyFilters);
document.getElementById("promoFilter").addEventListener("change", applyFilters);

// ---------- Modal ----------
function openModal(product) {
  currentProduct = product;
  currentGallery = product.product_images.length
    ? product.product_images
    : [{ url: "" }];
  currentGalleryIndex = 0;

  document.getElementById("modalName").textContent = product.name;
  document.getElementById("modalRef").textContent = product.ref_loja || "";
  document.getElementById("modalPrice").innerHTML = priceHTML(product);
  document.getElementById("modalDesc").textContent = product.description || "";
  document.getElementById("modalColors").textContent = (product.colors || []).join(", ") || "-";

  renderSizeOptions(product);
  updateWhatsappLink();

  updateGalleryImage();
  renderCombineWith(product);
  document.getElementById("modalOverlay").classList.add("open");
  document.querySelector(".modal")?.scrollTo({ top: 0 });
}

// Mostra, logo abaixo da imagem principal, a peça vinculada via "Combine
// com" (combine_com_id). So aparece se o produto tiver essa relacao
// configurada no admin; senao a secao fica oculta.
function renderCombineWith(product) {
  const wrap = document.getElementById("combineWith");
  const itemBtn = document.getElementById("combineWithItem");
  if (!wrap || !itemBtn) return;

  const related = product.combine_com_id
    ? allProducts.find((p) => p.id === product.combine_com_id)
    : null;

  if (!related) {
    wrap.style.display = "none";
    itemBtn.onclick = null;
    return;
  }

  const thumb = related.product_images && related.product_images[0]
    ? related.product_images[0].url
    : "";
  const label = related.name + (related.ref_loja ? " (" + related.ref_loja + ")" : "");

  const imgEl = document.getElementById("combineWithImg");
  imgEl.src = thumb;
  imgEl.alt = related.name || "";
  document.getElementById("combineWithName").textContent = label;

  wrap.style.display = "block";
  itemBtn.onclick = () => openModal(related);
}

// Renderiza os tamanhos como radios (em vez de texto), para o cliente
// escolher o tamanho desejado antes de perguntar no WhatsApp.
function renderSizeOptions(product) {
  const container = document.getElementById("modalSizes");
  container.innerHTML = "";
  const sizes = product.sizes || [];

  if (sizes.length === 0) {
    container.textContent = "-";
    return;
  }

  sizes.forEach((size, index) => {
    const id = `size-opt-${index}`;
    const label = document.createElement("label");
    label.className = "size-option";
    label.setAttribute("for", id);
    label.innerHTML = `
      <input type="radio" name="productSize" id="${id}" value="${size}" ${index === 0 ? "checked" : ""}>
      <span>${size}</span>
    `;
    container.appendChild(label);
  });
}

function getSelectedSize() {
  const checked = document.querySelector('input[name="productSize"]:checked');
  return checked ? checked.value : null;
}

// Monta o link do WhatsApp com referência do produto e o tamanho escolhido no radio.
function updateWhatsappLink() {
  if (!currentProduct) return;
  const size = getSelectedSize();
  const sizeText = size ? `, tamanho ${size}` : "";
  const refText = currentProduct.ref_loja ? ` (ref. ${currentProduct.ref_loja})` : "";
  const message = encodeURIComponent(
    `Olá! Tenho interesse na peça "${currentProduct.name}"${refText} (${formatPrice(effectivePrice(currentProduct))})${sizeText}. Ainda está disponível?`
  );
  document.getElementById("whatsappBtn").href = `https://wa.me/${WHATSAPP_NUMBER}?text=${message}`;
}

document.getElementById("modalSizes").addEventListener("change", (e) => {
  if (e.target.name === "productSize") {
    updateWhatsappLink();
  }
});

function updateGalleryImage() {
  document.getElementById("galleryImg").src = currentGallery[currentGalleryIndex].url;
  const counter = document.getElementById("galleryCounter");
  if (currentGallery.length > 1) {
    counter.textContent = `${currentGalleryIndex + 1}/${currentGallery.length}`;
    counter.style.display = "inline-block";
  } else {
    counter.style.display = "none";
  }
}

document.getElementById("galleryPrev").addEventListener("click", () => {
  currentGalleryIndex = (currentGalleryIndex - 1 + currentGallery.length) % currentGallery.length;
  updateGalleryImage();
});

document.getElementById("galleryNext").addEventListener("click", () => {
  currentGalleryIndex = (currentGalleryIndex + 1) % currentGallery.length;
  updateGalleryImage();
});

document.getElementById("closeModal").addEventListener("click", () => {
  document.getElementById("modalOverlay").classList.remove("open");
});

document.getElementById("modalOverlay").addEventListener("click", (e) => {
  if (e.target.id === "modalOverlay") {
    document.getElementById("modalOverlay").classList.remove("open");
  }
});

// ---------- Init ----------
loadCategories();
loadProducts();
