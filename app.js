(() => {
  const API_BASE = "https://api.escuelajs.co/api/v1";

  const els = {
    alertBox: document.getElementById("alertBox"),
    tbody: document.getElementById("productsTbody"),
    statusText: document.getElementById("statusText"),
    spinner: document.getElementById("loadingSpinner"),

    searchInput: document.getElementById("searchInput"),
    pageSizeSelect: document.getElementById("pageSizeSelect"),
    refreshBtn: document.getElementById("refreshBtn"),
    exportBtn: document.getElementById("exportBtn"),
    createBtn: document.getElementById("createBtn"),

    prevBtn: document.getElementById("prevBtn"),
    nextBtn: document.getElementById("nextBtn"),
    pageInfo: document.getElementById("pageInfo"),

    sortTitleBtn: document.getElementById("sortTitleBtn"),
    sortPriceBtn: document.getElementById("sortPriceBtn"),
    sortTitleIcon: document.getElementById("sortTitleIcon"),
    sortPriceIcon: document.getElementById("sortPriceIcon"),

    // detail modal
    detailModalEl: document.getElementById("detailModal"),
    detailModalTitle: document.getElementById("detailModalTitle"),
    detailView: document.getElementById("detailView"),
    detailEdit: document.getElementById("detailEdit"),
    detailImages: document.getElementById("detailImages"),
    detailId: document.getElementById("detailId"),
    detailPrice: document.getElementById("detailPrice"),
    detailCategory: document.getElementById("detailCategory"),
    detailSlug: document.getElementById("detailSlug"),
    detailDescription: document.getElementById("detailDescription"),
    detailHint: document.getElementById("detailHint"),

    editBtn: document.getElementById("editBtn"),
    saveBtn: document.getElementById("saveBtn"),
    cancelEditBtn: document.getElementById("cancelEditBtn"),

    editId: document.getElementById("editId"),
    editTitle: document.getElementById("editTitle"),
    editPrice: document.getElementById("editPrice"),
    editCategoryId: document.getElementById("editCategoryId"),
    editDescription: document.getElementById("editDescription"),
    editImages: document.getElementById("editImages"),

    // create modal
    createModalEl: document.getElementById("createModal"),
    createForm: document.getElementById("createForm"),
    createTitle: document.getElementById("createTitle"),
    createPrice: document.getElementById("createPrice"),
    createCategoryId: document.getElementById("createCategoryId"),
    createDescription: document.getElementById("createDescription"),
    createImages: document.getElementById("createImages"),
  };

  const state = {
    page: 1,
    pageSize: 10,
    search: "",
    sort: { field: null, dir: "asc" },
    items: [],
    viewItems: [],
    hasNext: false,
    categories: [],
    tooltips: [],
    currentDetail: null,

    // để biết item đang mở modal có tồn tại trên server không (API chung)
    currentDetailServerOk: true,
  };

  const detailModal = new bootstrap.Modal(els.detailModalEl);
  const createModal = new bootstrap.Modal(els.createModalEl);

  // ---------- Helpers ----------
  function setLoading(isLoading) {
    els.spinner.classList.toggle("d-none", !isLoading);
  }

  function showAlert(message, type = "danger") {
    els.alertBox.className = `alert alert-${type}`;
    els.alertBox.textContent = message;
    els.alertBox.classList.remove("d-none");
  }

  function hideAlert() {
    els.alertBox.classList.add("d-none");
  }

  function setDetailHint(text, kind = "muted") {
    // kind: muted | success | danger | warning | info
    els.detailHint.className = `small text-${kind}`;
    els.detailHint.textContent = text || "";
  }

  async function fetchJson(url, options) {
    const res = await fetch(url, options);
    const text = await res.text().catch(() => "");

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${text || res.statusText}`);
    }

    try {
      return JSON.parse(text);
    } catch {
      // nhiều lúc API trả text lạ -> báo rõ luôn
      throw new Error(`Response is not JSON: ${text.slice(0, 200)}`);
    }
  }

  function normalizeImageUrl(u) {
    return String(u ?? "").trim().replace(/^["']+|["']+$/g, "");
  }

  function parseImages(text) {
    return String(text || "")
      .split(/[\n,]+/g)
      .map(s => normalizeImageUrl(s))
      .filter(Boolean);
  }

  function escapeCsv(val) {
    const s = String(val ?? "");
    const needsQuote = /[",\n]/.test(s);
    const out = s.replace(/"/g, '""');
    return needsQuote ? `"${out}"` : out;
  }

  function formatNumber(n) {
    const num = Number(n);
    if (Number.isNaN(num)) return n;
    return num.toLocaleString("vi-VN");
  }

  // ---------- API ----------
  async function loadCategories() {
    const data = await fetchJson(`${API_BASE}/categories`);
    if (!Array.isArray(data)) throw new Error("Categories API không trả về mảng.");
    state.categories = data;
    fillCategorySelects();
  }

  function buildProductsUrl() {
    const offset = (state.page - 1) * state.pageSize;
    const params = new URLSearchParams();
    params.set("offset", String(offset));
    params.set("limit", String(state.pageSize));
    if (state.search.trim()) params.set("title", state.search.trim());
    return `${API_BASE}/products?${params.toString()}`;
  }

  async function loadProducts() {
    hideAlert();
    setLoading(true);

    try {
      const url = buildProductsUrl();
      const data = await fetchJson(url);
      if (!Array.isArray(data)) throw new Error("Products API không trả về mảng (API chung có thể đang lỗi).");

      state.items = data;
      state.viewItems = applySort([...state.items]);

      renderTable(state.viewItems);

      state.hasNext = state.items.length === state.pageSize;
      updatePaginationUI();
      updateStatusText();

      if (state.items.length === 0) {
        showAlert("API đang trả về 0 sản phẩm (API chung cả lớp có thể bị reset). Thử Refresh hoặc đổi pageSize.", "warning");
      }
    } catch (e) {
      showAlert(`Lỗi load products: ${e.message}`, "danger");
      els.tbody.innerHTML = `
        <tr><td colspan="5" class="text-center text-muted py-4">Không load được dữ liệu</td></tr>
      `;
      state.items = [];
      state.viewItems = [];
      state.hasNext = false;
      updatePaginationUI();
      els.statusText.textContent = "Load failed";
    } finally {
      setLoading(false);
    }
  }

  async function getProductById(id) {
    return fetchJson(`${API_BASE}/products/${id}`);
  }

  async function updateProduct(id, payload) {
    return fetchJson(`${API_BASE}/products/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  }

  async function createProduct(payload) {
    return fetchJson(`${API_BASE}/products/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  }

  // ---------- UI ----------
  function applySort(arr) {
    const { field, dir } = state.sort;
    if (!field) return arr;

    const sign = dir === "asc" ? 1 : -1;

    arr.sort((a, b) => {
      if (field === "price") return (Number(a.price) - Number(b.price)) * sign;
      if (field === "title") {
        return String(a.title || "").localeCompare(String(b.title || ""), "vi", { sensitivity: "base" }) * sign;
      }
      return 0;
    });

    return arr;
  }

  function updateSortIcons() {
    els.sortTitleIcon.className = "bi bi-arrow-down-up";
    els.sortPriceIcon.className = "bi bi-arrow-down-up";

    const { field, dir } = state.sort;
    const icon = dir === "asc" ? "bi bi-sort-alpha-down" : "bi bi-sort-alpha-up";
    const iconNum = dir === "asc" ? "bi bi-sort-numeric-down" : "bi bi-sort-numeric-up";

    if (field === "title") els.sortTitleIcon.className = icon;
    if (field === "price") els.sortPriceIcon.className = iconNum;
  }

  function disposeTooltips() {
    state.tooltips.forEach(t => t.dispose());
    state.tooltips = [];
  }

  function initTooltips() {
    disposeTooltips();
    const rows = els.tbody.querySelectorAll('[data-bs-toggle="tooltip"]');
    rows.forEach(row => {
      const t = bootstrap.Tooltip.getOrCreateInstance(row, {
        container: "body",
        placement: "top",
        trigger: "hover",
      });
      state.tooltips.push(t);
    });
  }

  function renderTable(items) {
    if (!items.length) {
      els.tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-4">No data</td></tr>`;
      return;
    }

    els.tbody.innerHTML = items.map(p => {
      const id = p.id ?? "";
      const title = p.title ?? "";
      const price = p.price ?? "";
      const categoryName = p.category?.name ?? "";
      const images = Array.isArray(p.images) ? p.images : [];
      const firstImg = normalizeImageUrl(images[0]) || "https://placehold.co/600x400?text=No+Image";
      const more = images.length > 1 ? `<span class="badge text-bg-light border ms-2">+${images.length - 1}</span>` : "";
      const desc = String(p.description ?? "").replace(/"/g, "'");

      return `
        <tr class="clickable-row"
            data-id="${id}"
            data-bs-toggle="tooltip"
            data-bs-title="${desc}">
          <td class="fw-semibold">${id}</td>
          <td>
            <div class="fw-semibold truncate-2">${title}</div>
            <div class="text-muted small">${p.slug ? p.slug : ""}</div>
          </td>
          <td class="fw-semibold">${formatNumber(price)}</td>
          <td>${categoryName}</td>
          <td>
            <div class="d-flex align-items-center">
              <img class="thumb border" src="${firstImg}" alt="img"
                   onerror="this.onerror=null; this.src='https://placehold.co/600x400?text=No+Image';" />
              ${more}
            </div>
          </td>
        </tr>
      `;
    }).join("");

    initTooltips();
    updateSortIcons();
  }

  function updatePaginationUI() {
    els.pageInfo.textContent = `Page ${state.page}`;
    els.prevBtn.disabled = state.page <= 1;
    els.nextBtn.disabled = !state.hasNext;
  }

  function updateStatusText() {
    const offset = (state.page - 1) * state.pageSize;
    const from = state.items.length ? offset + 1 : 0;
    const to = offset + state.items.length;
    const filter = state.search.trim() ? ` | filter title="${state.search.trim()}"` : "";
    const sort = state.sort.field ? ` | sort ${state.sort.field}:${state.sort.dir}` : "";
    els.statusText.textContent = `Showing ${from}-${to} (pageSize=${state.pageSize})${filter}${sort}`;
  }

  function fillCategorySelects() {
    const opts = state.categories
      .map(c => `<option value="${c.id}">${c.id} - ${c.name}</option>`)
      .join("");

    els.createCategoryId.innerHTML = opts;
    els.editCategoryId.innerHTML = opts;
  }

  // ---------- Detail Modal ----------
  function renderDetailImages(images) {
    const arr = (Array.isArray(images) ? images : [])
      .map(normalizeImageUrl)
      .filter(Boolean);

    if (!arr.length) {
      els.detailImages.innerHTML = `<div class="text-muted">No images</div>`;
      return;
    }

    const cid = "detailCarousel";
    const indicators = arr.map((_, i) =>
      `<button type="button" data-bs-target="#${cid}" data-bs-slide-to="${i}" class="${i === 0 ? "active" : ""}" aria-current="${i === 0 ? "true" : "false"}" aria-label="Slide ${i + 1}"></button>`
    ).join("");

    const slides = arr.map((url, i) =>
      `<div class="carousel-item ${i === 0 ? "active" : ""}">
        <img src="${url}" class="d-block w-100 rounded"
             style="max-height: 360px; object-fit: cover;"
             onerror="this.onerror=null; this.src='https://placehold.co/1200x800?text=No+Image';"
             alt="img-${i}">
      </div>`
    ).join("");

    els.detailImages.innerHTML = `
      <div id="${cid}" class="carousel slide" data-bs-ride="carousel">
        <div class="carousel-indicators">${indicators}</div>
        <div class="carousel-inner">${slides}</div>
        <button class="carousel-control-prev" type="button" data-bs-target="#${cid}" data-bs-slide="prev">
          <span class="carousel-control-prev-icon" aria-hidden="true"></span>
          <span class="visually-hidden">Previous</span>
        </button>
        <button class="carousel-control-next" type="button" data-bs-target="#${cid}" data-bs-slide="next">
          <span class="carousel-control-next-icon" aria-hidden="true"></span>
          <span class="visually-hidden">Next</span>
        </button>
      </div>
    `;
  }

  function setEditMode(on) {
    els.detailView.classList.toggle("d-none", on);
    els.detailEdit.classList.toggle("d-none", !on);

    els.editBtn.classList.toggle("d-none", on);
    els.saveBtn.classList.toggle("d-none", !on);
    els.cancelEditBtn.classList.toggle("d-none", !on);
  }

  // mở detail với fallback (API chung)
  async function openDetail(id, fallbackProduct = null) {
    setLoading(true);
    setDetailHint("", "muted");

    try {
      let p = null;
      let serverOk = true;

      try {
        p = await getProductById(id);
      } catch {
        serverOk = false;
        p = fallbackProduct; // dùng dữ liệu đang có ở bảng
      }

      if (!p) {
        showAlert(`Không có dữ liệu để hiển thị (id=${id}).`, "warning");
        return;
      }

      state.currentDetail = p;
      state.currentDetailServerOk = serverOk;

      els.detailModalTitle.textContent = p.title || "Product detail";
      els.detailId.textContent = p.id ?? "";
      els.detailPrice.textContent = formatNumber(p.price);
      els.detailCategory.textContent = `${p.category?.id ?? ""} - ${p.category?.name ?? ""}`;
      els.detailSlug.textContent = p.slug ?? "";
      els.detailDescription.textContent = p.description ?? "";
      renderDetailImages(p.images);

      // fill edit form
      els.editId.value = p.id ?? "";
      els.editTitle.value = p.title ?? "";
      els.editPrice.value = p.price ?? "";
      els.editDescription.value = p.description ?? "";
      els.editImages.value = (Array.isArray(p.images) ? p.images : []).join("\n");

      const catId = p.category?.id;
      if (catId != null) els.editCategoryId.value = String(catId);

      // nếu item không tồn tại trên server thì khóa Edit (PUT sẽ fail)
      els.editBtn.disabled = !serverOk;

      if (serverOk) {
        setDetailHint("Hover row để xem description (tooltip). Click Edit để cập nhật.", "muted");
      } else {
        setDetailHint("⚠️ ID này không tồn tại trên server (API chung bị thay đổi). Đang hiển thị dữ liệu từ bảng, Edit bị khóa.", "warning");
      }

      setEditMode(false);
      detailModal.show();
    } catch (e) {
      showAlert(`Lỗi load detail: ${e.message}`, "danger");
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveEdit() {
    const id = els.editId.value;
    if (!id) return;

    // chặn update nếu serverOk=false
    if (!state.currentDetailServerOk) {
      setDetailHint("⚠️ Không thể update vì item này không tồn tại trên server (API chung). Hãy tạo item mới rồi update item đó.", "warning");
      return;
    }

    const payload = {
      title: els.editTitle.value.trim(),
      price: Number(els.editPrice.value),
      description: els.editDescription.value.trim(),
      categoryId: Number(els.editCategoryId.value),
      images: parseImages(els.editImages.value),
    };

    if (!payload.title || Number.isNaN(payload.price) || !payload.description || Number.isNaN(payload.categoryId) || !payload.images.length) {
      showAlert("Vui lòng nhập đầy đủ Title/Price/Description/Category/Images", "warning");
      return;
    }

    hideAlert();
    setLoading(true);

    try {
      await updateProduct(id, payload);

      // ✅ hiện thông báo ngay trong modal (không bị mất)
      setDetailHint("✅ Update thành công!", "success");

      setEditMode(false);

      // refresh bảng thôi (không gọi lại openDetail để tránh hide/mất hint)
      await loadProducts();
    } catch (e) {
      setDetailHint(`❌ Update thất bại: ${e.message}`, "danger");
    } finally {
      setLoading(false);
    }
  }

  // ---------- CSV Export ----------
  function exportCsvCurrentView() {
    const rows = state.viewItems;
    const header = ["id", "title", "price", "category", "images"];

    const lines = [
      header.join(","),
      ...rows.map(p => {
        const id = p.id ?? "";
        const title = p.title ?? "";
        const price = p.price ?? "";
        const category = p.category?.name ?? "";
        const images = (Array.isArray(p.images) ? p.images : []).map(normalizeImageUrl).join("|");
        return [escapeCsv(id), escapeCsv(title), escapeCsv(price), escapeCsv(category), escapeCsv(images)].join(",");
      }),
    ];

    const bom = "\ufeff";
    const blob = new Blob([bom + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = `products_view_page${state.page}_size${state.pageSize}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // ---------- Events ----------
  let searchTimer = null;

  els.searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      state.search = els.searchInput.value;
      state.page = 1;
      await loadProducts();
    }, 300);
  });

  els.pageSizeSelect.addEventListener("change", async () => {
    state.pageSize = Number(els.pageSizeSelect.value);
    state.page = 1;
    await loadProducts();
  });

  els.refreshBtn.addEventListener("click", loadProducts);

  els.prevBtn.addEventListener("click", async () => {
    if (state.page <= 1) return;
    state.page -= 1;
    await loadProducts();
  });

  els.nextBtn.addEventListener("click", async () => {
    if (!state.hasNext) return;
    state.page += 1;
    await loadProducts();
  });

  els.sortTitleBtn.addEventListener("click", () => {
    if (state.sort.field !== "title") {
      state.sort.field = "title";
      state.sort.dir = "asc";
    } else {
      state.sort.dir = state.sort.dir === "asc" ? "desc" : "asc";
    }
    state.viewItems = applySort([...state.items]);
    renderTable(state.viewItems);
    updateStatusText();
  });

  els.sortPriceBtn.addEventListener("click", () => {
    if (state.sort.field !== "price") {
      state.sort.field = "price";
      state.sort.dir = "asc";
    } else {
      state.sort.dir = state.sort.dir === "asc" ? "desc" : "asc";
    }
    state.viewItems = applySort([...state.items]);
    renderTable(state.viewItems);
    updateStatusText();
  });

  els.exportBtn.addEventListener("click", exportCsvCurrentView);

  // click row -> open detail (có fallback)
  els.tbody.addEventListener("click", (e) => {
    const tr = e.target.closest("tr[data-id]");
    if (!tr) return;

    const id = tr.getAttribute("data-id");
    const pool = [...state.viewItems, ...state.items];
    const fallback = pool.find(x => String(x.id) === String(id)) || null;

    openDetail(id, fallback);
  });

  els.editBtn.addEventListener("click", () => setEditMode(true));
  els.cancelEditBtn.addEventListener("click", () => setEditMode(false));
  els.saveBtn.addEventListener("click", handleSaveEdit);

  // create modal
  els.createBtn.addEventListener("click", () => {
    els.createForm.reset();
    if (state.categories.length) els.createCategoryId.value = String(state.categories[0].id);
    createModal.show();
  });

  els.createForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const payload = {
      title: els.createTitle.value.trim(),
      price: Number(els.createPrice.value),
      description: els.createDescription.value.trim(),
      categoryId: Number(els.createCategoryId.value),
      images: parseImages(els.createImages.value),
    };

    if (!payload.title || Number.isNaN(payload.price) || !payload.description || Number.isNaN(payload.categoryId) || !payload.images.length) {
      showAlert("Vui lòng nhập đầy đủ Title/Price/Description/Category/Images", "warning");
      return;
    }

    hideAlert();
    setLoading(true);

    try {
  const created = await createProduct(payload);

  showAlert(`Tạo mới thành công! ID=${created?.id ?? "?"}`, "success");
  createModal.hide();

  // ✅ auto search để thấy item vừa tạo
  const createdTitle = created?.title || payload.title;
  state.search = createdTitle;
  els.searchInput.value = createdTitle;
  state.page = 1;

  await loadProducts();

  // ✅ mở luôn detail (fallback = created)
  if (created?.id != null) {
    openDetail(created.id, created);
  }
} catch (err) {
  showAlert(`Tạo mới thất bại: ${err.message}`, "danger");
}
 finally {
      setLoading(false);
    }
  });

  // ---------- Init ----------
  async function init() {
    try {
      setLoading(true);
      await loadCategories();
      await loadProducts();
    } catch (e) {
      showAlert(`Init lỗi: ${e.message}`, "danger");
    } finally {
      setLoading(false);
    }
  }

  init();
})();
