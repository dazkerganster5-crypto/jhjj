const API_BASE = "/api";
const ROOT_SECTION = "root";
const limitBytes = 50 * 1024 * 1024 * 1024;

const state = {
  selectedFiles: [],
  items: [],
  folders: [],
  isUploading: false,
  activeSectionId: ROOT_SECTION,
  uploadTargetId: ROOT_SECTION
};

const elements = {
  activeSectionMeta: document.getElementById("activeSectionMeta"),
  activeSectionTitle: document.getElementById("activeSectionTitle"),
  closePreviewButton: document.getElementById("closePreviewButton"),
  createFolderButton: document.getElementById("createFolderButton"),
  emptyState: document.getElementById("emptyState"),
  filePicker: document.getElementById("filePicker"),
  folderList: document.getElementById("folderList"),
  folderNameInput: document.getElementById("folderNameInput"),
  folderPicker: document.getElementById("folderPicker"),
  foldersEmpty: document.getElementById("foldersEmpty"),
  freeSpace: document.getElementById("freeSpace"),
  itemCount: document.getElementById("itemCount"),
  itemsBody: document.getElementById("itemsBody"),
  itemsTable: document.getElementById("itemsTable"),
  libraryNote: document.getElementById("libraryNote"),
  libraryTitle: document.getElementById("libraryTitle"),
  message: document.getElementById("message"),
  pickAnythingButton: document.getElementById("pickAnythingButton"),
  pickFilesButton: document.getElementById("pickFilesButton"),
  pickFoldersButton: document.getElementById("pickFoldersButton"),
  previewBox: document.getElementById("previewBox"),
  previewEmpty: document.getElementById("previewEmpty"),
  previewMeta: document.getElementById("previewMeta"),
  previewTitle: document.getElementById("previewTitle"),
  previewVideo: document.getElementById("previewVideo"),
  progressBlock: document.getElementById("progressBlock"),
  progressFill: document.getElementById("progressFill"),
  progressLabel: document.getElementById("progressLabel"),
  progressMeta: document.getElementById("progressMeta"),
  refreshButton: document.getElementById("refreshButton"),
  selectionCount: document.getElementById("selectionCount"),
  selectionList: document.getElementById("selectionList"),
  selectionNotice: document.getElementById("selectionNotice"),
  selectionSize: document.getElementById("selectionSize"),
  selectionTarget: document.getElementById("selectionTarget"),
  uploadButton: document.getElementById("uploadButton"),
  uploadFolderSelect: document.getElementById("uploadFolderSelect"),
  usageFill: document.getElementById("usageFill"),
  usageText: document.getElementById("usageText"),
  usedSpace: document.getElementById("usedSpace")
};

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 B";
  }

  const units = ["B", "KB", "MB", "GB", "TB"];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exponent;
  const digits = exponent >= 3 ? 2 : exponent >= 1 ? 1 : 0;
  return `${value.toFixed(digits)} ${units[exponent]}`;
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Sin fecha";
  }

  return new Intl.DateTimeFormat("es-PY", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

function showMessage(text, type = "success") {
  elements.message.textContent = text;
  elements.message.className = `message ${type}`;
}

function hideMessage() {
  elements.message.textContent = "";
  elements.message.className = "message hidden";
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getFolderById(folderId) {
  return state.folders.find((folder) => folder.id === folderId) || null;
}

function ensureValidSectionSelection() {
  if (state.activeSectionId !== ROOT_SECTION && !getFolderById(state.activeSectionId)) {
    state.activeSectionId = ROOT_SECTION;
  }

  if (state.uploadTargetId !== ROOT_SECTION && !getFolderById(state.uploadTargetId)) {
    state.uploadTargetId = ROOT_SECTION;
  }
}

function getSectionLabel(sectionId) {
  if (sectionId === ROOT_SECTION) {
    return "General";
  }

  const folder = getFolderById(sectionId);
  return folder ? folder.name : "General";
}

function getSectionItems(sectionId) {
  if (sectionId === ROOT_SECTION) {
    return state.items.filter((item) => !item.folderId);
  }

  return state.items.filter((item) => item.folderId === sectionId);
}

function getSectionStats(sectionId) {
  if (sectionId === ROOT_SECTION) {
    const items = getSectionItems(ROOT_SECTION);
    return {
      itemCount: items.length,
      usedBytes: items.reduce((total, item) => total + item.size, 0)
    };
  }

  const folder = getFolderById(sectionId);
  return {
    itemCount: folder?.itemCount || 0,
    usedBytes: folder?.usedBytes || 0
  };
}

function getSelectionSize() {
  return state.selectedFiles.reduce((total, entry) => total + entry.file.size, 0);
}

function updateUploadButton() {
  elements.uploadButton.disabled = state.selectedFiles.length === 0 || state.isUploading;
}

function renderFolderOptions() {
  const selectedValue = state.uploadTargetId === ROOT_SECTION ? "" : state.uploadTargetId;
  elements.uploadFolderSelect.innerHTML = '<option value="">General</option>';

  state.folders.forEach((folder) => {
    const option = document.createElement("option");
    option.value = folder.id;
    option.textContent = folder.name;
    elements.uploadFolderSelect.appendChild(option);
  });

  elements.uploadFolderSelect.value = selectedValue;

  if (elements.uploadFolderSelect.value !== selectedValue) {
    state.uploadTargetId = ROOT_SECTION;
    elements.uploadFolderSelect.value = "";
  }
}

function renderFolderCards() {
  const generalStats = getSectionStats(ROOT_SECTION);
  elements.folderList.innerHTML = "";

  const generalCard = document.createElement("button");
  generalCard.className = `folder-card${state.activeSectionId === ROOT_SECTION ? " active" : ""}`;
  generalCard.dataset.sectionId = ROOT_SECTION;
  generalCard.innerHTML = `
    <span class="folder-name">General</span>
    <span class="folder-copy">Seccion principal para cualquier archivo.</span>
    <span class="folder-stats">${generalStats.itemCount} archivos | ${formatBytes(generalStats.usedBytes)}</span>
  `;
  elements.folderList.appendChild(generalCard);

  state.folders.forEach((folder) => {
    const card = document.createElement("button");
    card.className = `folder-card${state.activeSectionId === folder.id ? " active" : ""}`;
    card.dataset.sectionId = folder.id;
    card.innerHTML = `
      <span class="folder-name">${escapeHtml(folder.name)}</span>
      <span class="folder-copy">Contenido guardado en una seccion separada.</span>
      <span class="folder-stats">${folder.itemCount || 0} archivos | ${formatBytes(folder.usedBytes || 0)}</span>
    `;
    elements.folderList.appendChild(card);
  });

  elements.foldersEmpty.classList.toggle("hidden", state.folders.length > 0);
}

function renderStatus(status) {
  if (!status) {
    return;
  }

  const percent = Math.min(100, (status.usedBytes / status.limitBytes) * 100 || 0);
  elements.usedSpace.textContent = formatBytes(status.usedBytes);
  elements.freeSpace.textContent = formatBytes(status.availableBytes);
  elements.itemCount.textContent = String(status.itemCount);
  elements.usageText.textContent = `${percent.toFixed(2)}% del limite utilizado`;
  elements.usageFill.style.width = `${percent}%`;
}

function renderSelection() {
  const totalSize = getSelectionSize();
  elements.selectionTarget.textContent = getSectionLabel(state.uploadTargetId);
  elements.selectionCount.textContent = `${state.selectedFiles.length} archivo${state.selectedFiles.length === 1 ? "" : "s"}`;
  elements.selectionSize.textContent = formatBytes(totalSize);
  elements.selectionList.innerHTML = "";

  if (state.selectedFiles.length === 0) {
    elements.selectionNotice.classList.remove("hidden");
    updateUploadButton();
    return;
  }

  elements.selectionNotice.classList.add("hidden");

  state.selectedFiles.slice(0, 18).forEach((entry) => {
    const item = document.createElement("li");
    item.className = "selection-item";
    item.innerHTML = `
      <div>
        <strong>${escapeHtml(entry.file.name)}</strong>
        <span class="selection-path">${escapeHtml(entry.relativePath)}</span>
      </div>
      <span>${formatBytes(entry.file.size)}</span>
    `;
    elements.selectionList.appendChild(item);
  });

  if (state.selectedFiles.length > 18) {
    const extra = document.createElement("li");
    extra.className = "selection-item";
    extra.innerHTML = `
      <div>
        <strong>Y ${state.selectedFiles.length - 18} mas</strong>
        <span class="selection-path">La cola completa se subira en orden.</span>
      </div>
      <span>${formatBytes(totalSize)}</span>
    `;
    elements.selectionList.appendChild(extra);
  }

  updateUploadButton();
}

function renderLibraryHeader() {
  const label = getSectionLabel(state.activeSectionId);
  const stats = getSectionStats(state.activeSectionId);
  elements.libraryTitle.textContent = `Contenido de ${label}`;
  elements.activeSectionTitle.textContent = label;
  elements.activeSectionMeta.textContent = `${stats.itemCount} archivos | ${formatBytes(stats.usedBytes)} usados`;
  elements.libraryNote.textContent = state.activeSectionId === ROOT_SECTION
    ? "Estas viendo el contenido guardado en la seccion principal."
    : `Estas viendo solo lo guardado dentro de la carpeta "${label}".`;
}

function closePreview() {
  elements.previewVideo.pause();
  elements.previewVideo.removeAttribute("src");
  elements.previewVideo.load();
  elements.previewBox.classList.add("hidden");
  elements.closePreviewButton.classList.add("hidden");
  elements.previewEmpty.classList.remove("hidden");
}

function openPreview(item) {
  if (!item.mimeType || !item.mimeType.startsWith("video/")) {
    showMessage("Solo se puede mostrar vista previa para videos compatibles.", "error");
    return;
  }

  elements.previewTitle.textContent = item.name;
  elements.previewMeta.textContent = `${item.logicalPath} | ${formatBytes(item.size)}`;
  elements.previewVideo.src = `${API_BASE}/files/${encodeURIComponent(item.id)}`;
  elements.previewBox.classList.remove("hidden");
  elements.closePreviewButton.classList.remove("hidden");
  elements.previewEmpty.classList.add("hidden");
  elements.previewVideo.load();
}

function renderItems() {
  const items = getSectionItems(state.activeSectionId);
  renderLibraryHeader();
  elements.itemsBody.innerHTML = "";

  if (items.length === 0) {
    elements.emptyState.textContent = state.activeSectionId === ROOT_SECTION
      ? "No hay elementos guardados en la seccion General."
      : `No hay elementos guardados en la carpeta "${getSectionLabel(state.activeSectionId)}".`;
    elements.emptyState.classList.remove("hidden");
    elements.itemsTable.classList.add("hidden");
    return;
  }

  elements.emptyState.classList.add("hidden");
  elements.itemsTable.classList.remove("hidden");

  items.forEach((item) => {
    const row = document.createElement("tr");
    const previewDisabled = item.mimeType && item.mimeType.startsWith("video/") ? "" : "disabled";
    row.innerHTML = `
      <td>
        <strong class="table-name">${escapeHtml(item.name)}</strong>
      </td>
      <td>
        <span class="table-path">${escapeHtml(item.relativePath)}</span>
      </td>
      <td>${formatBytes(item.size)}</td>
      <td>
        <span class="table-type">${escapeHtml(item.mimeType || "application/octet-stream")}</span>
      </td>
      <td>
        <span class="table-date">${escapeHtml(formatDate(item.uploadedAt))}</span>
      </td>
      <td>
        <div class="action-group">
          <a class="action-chip" href="${API_BASE}/files/${encodeURIComponent(item.id)}?download=1">Descargar</a>
          <button class="action-chip preview-button" data-id="${item.id}" ${previewDisabled}>Ver video</button>
          <button class="action-chip danger delete-button" data-id="${item.id}">Eliminar</button>
        </div>
      </td>
    `;
    elements.itemsBody.appendChild(row);
  });
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload.error || "No se pudo completar la solicitud.");
  }

  return payload;
}

function addSelectedFiles(fileList) {
  const entries = Array.from(fileList || []).map((file) => ({
    file,
    relativePath: file.webkitRelativePath || file.name
  }));

  state.selectedFiles.push(...entries);
  renderSelection();
}

function updateProgress(currentIndex, totalFiles, ratio, fileName) {
  const overallRatio = totalFiles === 0 ? 0 : ((currentIndex - 1) + ratio) / totalFiles;
  elements.progressFill.style.width = `${Math.max(0, Math.min(100, overallRatio * 100))}%`;
  elements.progressLabel.textContent = `Subiendo: ${fileName}`;
  elements.progressMeta.textContent = `${currentIndex} / ${totalFiles}`;
}

function uploadSingleFile(entry, currentIndex, totalFiles, folderId) {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append("file", entry.file);
    formData.append("fileName", entry.file.name);
    formData.append("relativePath", entry.relativePath);
    formData.append("folderId", folderId === ROOT_SECTION ? "" : folderId);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE}/upload`);
    xhr.responseType = "json";

    xhr.upload.onprogress = (event) => {
      const ratio = event.lengthComputable && event.total > 0 ? event.loaded / event.total : 0;
      updateProgress(currentIndex, totalFiles, ratio, entry.relativePath);
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        updateProgress(currentIndex, totalFiles, 1, entry.relativePath);
        resolve(xhr.response);
        return;
      }

      const errorText = xhr.response && xhr.response.error ? xhr.response.error : "No se pudo subir el archivo.";
      reject(new Error(errorText));
    };

    xhr.onerror = () => {
      reject(new Error("La conexion se interrumpio durante la subida."));
    };

    xhr.send(formData);
  });
}

async function refreshData(showToast = false) {
  const payload = await fetchJson(`${API_BASE}/items`);
  state.items = payload.items || [];
  state.folders = payload.folders || [];
  ensureValidSectionSelection();
  renderFolderOptions();
  renderFolderCards();
  renderItems();
  renderStatus(payload.status);
  renderSelection();

  if (showToast) {
    showMessage("La biblioteca se actualizo correctamente.", "success");
  }
}

async function handleDelete(itemId) {
  const item = state.items.find((entry) => entry.id === itemId);
  if (!item) {
    return;
  }

  const confirmed = window.confirm(`Se eliminara "${item.name}". Quieres continuar?`);
  if (!confirmed) {
    return;
  }

  try {
    hideMessage();
    const payload = await fetchJson(`${API_BASE}/items/${encodeURIComponent(itemId)}`, {
      method: "DELETE"
    });
    renderStatus(payload.status);
    closePreview();
    await refreshData();
    showMessage(`"${item.name}" fue eliminado.`, "success");
  } catch (error) {
    showMessage(error.message, "error");
  }
}

async function handleCreateFolder() {
  const name = elements.folderNameInput.value.trim();

  if (!name) {
    showMessage("Escribe un nombre para la carpeta personalizada.", "error");
    return;
  }

  try {
    hideMessage();
    const payload = await fetchJson(`${API_BASE}/folders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ name })
    });

    elements.folderNameInput.value = "";
    state.uploadTargetId = payload.folder.id;
    state.activeSectionId = payload.folder.id;
    await refreshData();
    showMessage(`La carpeta "${payload.folder.name}" fue creada.`, "success");
  } catch (error) {
    showMessage(error.message, "error");
  }
}

async function handleUpload() {
  if (state.selectedFiles.length === 0 || state.isUploading) {
    return;
  }

  const currentSelectionSize = getSelectionSize();
  if (currentSelectionSize > limitBytes) {
    showMessage("La seleccion supera por si sola el limite total de 50 GB.", "error");
    return;
  }

  const targetId = state.uploadTargetId;
  state.isUploading = true;
  hideMessage();
  updateUploadButton();
  elements.progressBlock.classList.remove("hidden");
  elements.progressFill.style.width = "0%";
  elements.progressLabel.textContent = "Preparando subida...";
  elements.progressMeta.textContent = `0 / ${state.selectedFiles.length}`;

  try {
    for (let index = 0; index < state.selectedFiles.length; index += 1) {
      const entry = state.selectedFiles[index];
      await uploadSingleFile(entry, index + 1, state.selectedFiles.length, targetId);
    }

    state.selectedFiles = [];
    renderSelection();
    await refreshData();
    showMessage(`Los archivos se guardaron en "${getSectionLabel(targetId)}".`, "success");
  } catch (error) {
    showMessage(error.message, "error");
  } finally {
    state.isUploading = false;
    updateUploadButton();
    elements.progressBlock.classList.add("hidden");
  }
}

function bindEvents() {
  elements.pickAnythingButton.addEventListener("click", () => {
    elements.filePicker.click();
  });

  elements.pickFilesButton.addEventListener("click", () => {
    elements.filePicker.click();
  });

  elements.pickFoldersButton.addEventListener("click", () => {
    elements.folderPicker.click();
  });

  elements.filePicker.addEventListener("change", (event) => {
    addSelectedFiles(event.target.files);
    event.target.value = "";
  });

  elements.folderPicker.addEventListener("change", (event) => {
    addSelectedFiles(event.target.files);
    event.target.value = "";
  });

  elements.uploadFolderSelect.addEventListener("change", () => {
    state.uploadTargetId = elements.uploadFolderSelect.value || ROOT_SECTION;
    renderSelection();
  });

  elements.uploadButton.addEventListener("click", handleUpload);
  elements.createFolderButton.addEventListener("click", handleCreateFolder);

  elements.folderNameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      handleCreateFolder();
    }
  });

  elements.refreshButton.addEventListener("click", async () => {
    try {
      hideMessage();
      await refreshData(true);
    } catch (error) {
      showMessage(error.message, "error");
    }
  });

  elements.folderList.addEventListener("click", (event) => {
    const card = event.target.closest(".folder-card");
    if (!card) {
      return;
    }

    state.activeSectionId = card.dataset.sectionId || ROOT_SECTION;
    state.uploadTargetId = state.activeSectionId;
    renderFolderOptions();
    renderFolderCards();
    renderItems();
    renderSelection();
    closePreview();
  });

  elements.itemsBody.addEventListener("click", (event) => {
    const previewButton = event.target.closest(".preview-button");
    if (previewButton && !previewButton.disabled) {
      const item = state.items.find((entry) => entry.id === previewButton.dataset.id);
      if (item) {
        openPreview(item);
      }
      return;
    }

    const deleteButton = event.target.closest(".delete-button");
    if (deleteButton) {
      handleDelete(deleteButton.dataset.id);
    }
  });

  elements.closePreviewButton.addEventListener("click", closePreview);
}

async function init() {
  bindEvents();
  renderSelection();

  try {
    await refreshData();
  } catch (error) {
    showMessage(error.message, "error");
  }
}

init();
