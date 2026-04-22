import { getStore } from "@netlify/blobs";

const SECRET_NAMESPACE = "ALMCENMNO";
const META_STORE = getStore(`${SECRET_NAMESPACE}-meta`);
const FILE_STORE = getStore(`${SECRET_NAMESPACE}-files`);
const STATE_KEY = `${SECRET_NAMESPACE}/app-state`;
const MAX_STORAGE_BYTES = 50 * 1024 * 1024 * 1024;
const MAX_SINGLE_FILE_BYTES = 5 * 1024 * 1024 * 1024;
const WINDOWS_RESERVED_NAMES = new Set([
  "con",
  "prn",
  "aux",
  "nul",
  "com1",
  "com2",
  "com3",
  "com4",
  "com5",
  "com6",
  "com7",
  "com8",
  "com9",
  "lpt1",
  "lpt2",
  "lpt3",
  "lpt4",
  "lpt5",
  "lpt6",
  "lpt7",
  "lpt8",
  "lpt9"
]);

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function createError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function sanitizeSegment(segment) {
  const collapsed = String(segment || "")
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
    .replace(/\.+$/g, "")
    .replace(/\s+$/g, "");

  const safe = collapsed || "archivo";
  const lowerSafe = safe.toLowerCase();
  return WINDOWS_RESERVED_NAMES.has(lowerSafe) ? `${safe}_item` : safe;
}

function sanitizeRelativePath(inputPath) {
  const parts = String(inputPath || "")
    .replace(/\\/g, "/")
    .split("/")
    .map((part) => part.trim())
    .filter((part) => part && part !== "." && part !== "..")
    .map(sanitizeSegment);

  return parts.length > 0 ? parts.join("/") : "archivo";
}

function slugifyFolderName(name) {
  return sanitizeSegment(name)
    .replace(/\s+/g, "-")
    .replace(/_+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase() || "carpeta";
}

async function readState() {
  const stored = await META_STORE.get(STATE_KEY, { type: "json" });

  if (!stored || typeof stored !== "object") {
    return { version: 1, folders: [], items: [] };
  }

  return {
    version: 1,
    folders: Array.isArray(stored.folders) ? stored.folders : [],
    items: Array.isArray(stored.items) ? stored.items : []
  };
}

async function writeState(state) {
  await META_STORE.setJSON(STATE_KEY, state);
}

function getFolderById(state, folderId) {
  return state.folders.find((folder) => folder.id === folderId) || null;
}

function createUniqueFolderSlug(state, name) {
  const base = slugifyFolderName(name);
  const used = new Set(state.folders.map((folder) => folder.slug.toLowerCase()));
  let candidate = base;
  let index = 0;

  while (used.has(candidate.toLowerCase())) {
    index += 1;
    candidate = `${base}-${index}`;
  }

  return candidate;
}

function createUniqueRelativePath(state, requestedPath, folderId) {
  const safePath = sanitizeRelativePath(requestedPath);
  const ext = safePath.includes(".") ? safePath.slice(safePath.lastIndexOf(".")) : "";
  const baseName = ext ? safePath.slice(0, -ext.length).split("/").pop() : safePath.split("/").pop();
  const dirName = safePath.includes("/") ? safePath.slice(0, safePath.lastIndexOf("/")) : "";
  const used = new Set(
    state.items
      .filter((item) => (item.folderId || null) === (folderId || null))
      .map((item) => String(item.relativePath || "").toLowerCase())
  );

  let candidate = safePath;
  let index = 0;

  while (used.has(candidate.toLowerCase())) {
    index += 1;
    const nextName = `${baseName} (${index})${ext}`;
    candidate = dirName ? `${dirName}/${nextName}` : nextName;
  }

  return candidate;
}

function buildStatus(state) {
  const usedBytes = state.items.reduce((total, item) => total + item.size, 0);
  return {
    ok: true,
    limitBytes: MAX_STORAGE_BYTES,
    usedBytes,
    availableBytes: Math.max(0, MAX_STORAGE_BYTES - usedBytes),
    itemCount: state.items.length
  };
}

function buildFolderStats(state) {
  const stats = new Map();
  state.folders.forEach((folder) => {
    stats.set(folder.id, { itemCount: 0, usedBytes: 0 });
  });

  state.items.forEach((item) => {
    if (!item.folderId || !stats.has(item.folderId)) {
      return;
    }

    const current = stats.get(item.folderId);
    current.itemCount += 1;
    current.usedBytes += item.size;
  });

  return stats;
}

function getPublicFolders(state) {
  const stats = buildFolderStats(state);
  return [...state.folders]
    .sort((left, right) => new Date(left.createdAt) - new Date(right.createdAt))
    .map((folder) => ({
      id: folder.id,
      name: folder.name,
      slug: folder.slug,
      createdAt: folder.createdAt,
      itemCount: stats.get(folder.id)?.itemCount || 0,
      usedBytes: stats.get(folder.id)?.usedBytes || 0
    }));
}

function getPublicItems(state) {
  return [...state.items]
    .sort((left, right) => new Date(right.uploadedAt) - new Date(left.uploadedAt))
    .map((item) => {
      const folder = item.folderId ? getFolderById(state, item.folderId) : null;
      return {
        id: item.id,
        name: item.name,
        relativePath: item.relativePath,
        logicalPath: folder ? `${folder.name}/${item.relativePath}` : item.relativePath,
        size: item.size,
        mimeType: item.mimeType,
        uploadedAt: item.uploadedAt,
        folderId: folder ? folder.id : null,
        folderName: folder ? folder.name : null
      };
    });
}

function parseApiPath(request) {
  const url = new URL(request.url);
  let pathname = url.pathname || "/";

  if (pathname.startsWith("/.netlify/functions/api")) {
    pathname = pathname.replace(/^\/\.netlify\/functions\/api/, "") || "/";
  } else if (pathname.startsWith("/api")) {
    pathname = pathname.replace(/^\/api/, "") || "/";
  }

  if (!pathname.startsWith("/")) {
    pathname = `/${pathname}`;
  }

  return { pathname, url };
}

async function handleGetItems() {
  const state = await readState();
  return json({
    ok: true,
    items: getPublicItems(state),
    folders: getPublicFolders(state),
    status: buildStatus(state)
  });
}

async function handleGetStatus() {
  const state = await readState();
  return json(buildStatus(state));
}

async function handleCreateFolder(request) {
  const state = await readState();
  const body = await request.json().catch(() => {
    throw createError(400, "El cuerpo JSON no es valido.");
  });
  const rawName = sanitizeSegment(typeof body?.name === "string" ? body.name : "").slice(0, 60);

  if (!rawName) {
    throw createError(400, "Escribe un nombre valido para la carpeta.");
  }

  if (state.folders.some((folder) => folder.name.toLowerCase() === rawName.toLowerCase())) {
    throw createError(409, "Ya existe una carpeta con ese nombre.");
  }

  const folder = {
    id: crypto.randomUUID(),
    name: rawName,
    slug: createUniqueFolderSlug(state, rawName),
    createdAt: new Date().toISOString()
  };

  state.folders.push(folder);
  await writeState(state);

  return json({
    ok: true,
    folder,
    folders: getPublicFolders(state),
    status: buildStatus(state)
  }, 201);
}

async function handleUpload(request) {
  const state = await readState();
  const form = await request.formData();
  const file = form.get("file");
  const folderId = String(form.get("folderId") || "").trim() || null;
  const relativePathInput = String(form.get("relativePath") || form.get("fileName") || "archivo");
  const folder = folderId ? getFolderById(state, folderId) : null;

  if (!file || typeof file !== "object" || typeof file.arrayBuffer !== "function") {
    throw createError(400, "No se recibio ningun archivo valido.");
  }

  if (folderId && !folder) {
    throw createError(404, "La carpeta de destino no existe.");
  }

  if (file.size > MAX_SINGLE_FILE_BYTES) {
    throw createError(413, "Netlify admite hasta 5 GB por archivo individual.");
  }

  const usedBytes = state.items.reduce((total, item) => total + item.size, 0);
  if (usedBytes + file.size > MAX_STORAGE_BYTES) {
    throw createError(413, "No hay espacio disponible. El limite total es de 50 GB.");
  }

  const relativePath = createUniqueRelativePath(state, relativePathInput, folder ? folder.id : null);
  const blobKey = `${SECRET_NAMESPACE}/${folder ? folder.slug : "general"}/${crypto.randomUUID()}-${sanitizeSegment(file.name)}`;
  const item = {
    id: crypto.randomUUID(),
    blobKey,
    name: sanitizeSegment(file.name),
    relativePath,
    size: file.size,
    mimeType: file.type || "application/octet-stream",
    uploadedAt: new Date().toISOString(),
    folderId: folder ? folder.id : null
  };

  await FILE_STORE.set(blobKey, file);
  state.items.unshift(item);
  await writeState(state);

  return json({
    ok: true,
    item: getPublicItems(state).find((entry) => entry.id === item.id),
    status: buildStatus(state)
  }, 201);
}

async function handleDeleteItem(itemId) {
  const state = await readState();
  const itemIndex = state.items.findIndex((item) => item.id === itemId);

  if (itemIndex === -1) {
    throw createError(404, "No se encontro el archivo solicitado.");
  }

  const [item] = state.items.splice(itemIndex, 1);
  await FILE_STORE.delete(item.blobKey);
  await writeState(state);

  return json({
    ok: true,
    status: buildStatus(state)
  });
}

async function handleDownload(itemId, url) {
  const state = await readState();
  const item = state.items.find((entry) => entry.id === itemId);

  if (!item) {
    throw createError(404, "No se encontro el archivo solicitado.");
  }

  const fileStream = await FILE_STORE.get(item.blobKey, { type: "stream" });
  if (fileStream === null) {
    throw createError(404, "El archivo no esta disponible.");
  }

  const disposition = url.searchParams.get("download") === "1" ? "attachment" : "inline";
  const encodedName = encodeURIComponent(item.name);

  return new Response(fileStream, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": item.mimeType || "application/octet-stream",
      "Content-Length": String(item.size),
      "Content-Disposition": `${disposition}; filename*=UTF-8''${encodedName}`
    }
  });
}

export default async function handler(request) {
  try {
    const { pathname, url } = parseApiPath(request);

    if (request.method === "GET" && pathname === "/status") {
      return await handleGetStatus();
    }

    if (request.method === "GET" && pathname === "/items") {
      return await handleGetItems();
    }

    if (request.method === "POST" && pathname === "/folders") {
      return await handleCreateFolder(request);
    }

    if (request.method === "POST" && pathname === "/upload") {
      return await handleUpload(request);
    }

    if (request.method === "DELETE" && pathname.startsWith("/items/")) {
      return await handleDeleteItem(decodeURIComponent(pathname.slice("/items/".length)));
    }

    if (request.method === "GET" && pathname.startsWith("/files/")) {
      return await handleDownload(decodeURIComponent(pathname.slice("/files/".length)), url);
    }

    return json({ ok: false, error: "Ruta no encontrada." }, 404);
  } catch (error) {
    const status = Number.isInteger(error?.status) ? error.status : 500;
    const message = status === 500 ? "Ocurrio un error interno." : error.message;
    return json({ ok: false, error: message }, status);
  }
}

export const config = {
  path: "/api/*"
};
