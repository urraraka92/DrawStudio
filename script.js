
"use strict";

// =============================================
// DRAWSTUDIO PRO V3 — MOTEUR DE DESSIN
// =============================================

const canvas = document.getElementById("drawingCanvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });

const canvasStage = document.getElementById("canvasStage");
const colorPicker = document.getElementById("colorPicker");
const brushSize = document.getElementById("brushSize");
const brushOpacity = document.getElementById("brushOpacity");

const colorHex = document.getElementById("colorHex");
const sizeValue = document.getElementById("sizeValue");
const opacityValue = document.getElementById("opacityValue");

const currentColorPreview = document.getElementById("currentColorPreview");
const layersList = document.getElementById("layersList");

const toast = document.getElementById("toast");
const undoBtn = document.getElementById("undoBtn");
const redoBtn = document.getElementById("redoBtn");

const WIDTH = canvas.width;
const HEIGHT = canvas.height;

// =============================================
// ÉTAT DE L'APPLICATION
// =============================================

let currentTool = "brush";
let currentColor = "#9065ff";
let currentSize = 12;
let currentOpacity = 100;
let currentBackground = "white";

let zoom = 100;
let showGrid = true;

let layers = [];
let activeLayerId = null;
let nextLayerId = 1;

let isDrawing = false;
let startPoint = null;
let lastPoint = null;
let originalImage = null;
let pointerId = null;

let undoStack = [];
let redoStack = [];

let toastTimer = null;

// =============================================
// CRÉATION DES CALQUES
// =============================================

function createLayer(name, id = null) {
  const layerCanvas = document.createElement("canvas");

  layerCanvas.width = WIDTH;
  layerCanvas.height = HEIGHT;

  const layerContext = layerCanvas.getContext("2d", {
    willReadFrequently: true
  });

  const layerId = id === null ? nextLayerId++ : id;

  nextLayerId = Math.max(nextLayerId, layerId + 1);

  return {
    id: layerId,
    name,
    canvas: layerCanvas,
    ctx: layerContext,
    visible: true
  };
}

function getActiveLayer() {
  return layers.find(layer => layer.id === activeLayerId) || null;
}

// =============================================
// NOTIFICATIONS
// =============================================

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2300);
}

// =============================================
// INITIALISATION
// =============================================

function initialize() {
  const firstLayer = createLayer("Calque 1");

  layers.push(firstLayer);
  activeLayerId = firstLayer.id;

  updateColorInterface();
  updateBrushInterface();
  updateZoom();

  renderLayers();
  updateComposite();

  saveHistory();

  console.log("DrawStudio Pro V3 initialisé.");
}

// =============================================
// AFFICHAGE DES CALQUES
// =============================================

// Le canvas principal est uniquement un affichage.
// Chaque calque possède son propre canvas indépendant.

function updateComposite() {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);

  for (const layer of layers) {
    if (layer.visible) {
      ctx.drawImage(layer.canvas, 0, 0);
    }
  }
}

// =============================================
// OUTILS
// =============================================

document.querySelectorAll(".tool-button").forEach(button => {
  button.addEventListener("click", () => {
    selectTool(button.dataset.tool);
  });
});

function selectTool(tool) {
  currentTool = tool;

  document.querySelectorAll(".tool-button").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.tool === tool
    );
  });

  const cursors = {
    brush: "crosshair",
    pencil: "crosshair",
    eraser: "cell",
    line: "crosshair",
    rect: "crosshair",
    ellipse: "crosshair",
    eyedropper: "copy"
  };

  canvas.style.cursor = cursors[tool] || "crosshair";
}

// =============================================
// COULEURS
// =============================================

function updateColorInterface() {
  colorPicker.value = currentColor;
  colorHex.textContent = currentColor.toUpperCase();

  currentColorPreview.style.background = currentColor;

  document.querySelectorAll(".palette button").forEach(button => {
    button.classList.toggle(
      "selected",
      button.dataset.color.toLowerCase() === currentColor.toLowerCase()
    );
  });
}

colorPicker.addEventListener("input", event => {
  currentColor = event.target.value;
  updateColorInterface();
});

document.querySelectorAll(".palette button").forEach(button => {
  button.addEventListener("click", () => {
    currentColor = button.dataset.color;
    updateColorInterface();
  });
});

// =============================================
// TAILLE ET OPACITÉ
// =============================================

function updateBrushInterface() {
  sizeValue.textContent = `${currentSize} px`;
  opacityValue.textContent = `${currentOpacity} %`;
}

brushSize.addEventListener("input", event => {
  currentSize = Number(event.target.value);
  updateBrushInterface();
});

brushOpacity.addEventListener("input", event => {
  currentOpacity = Number(event.target.value);
  updateBrushInterface();
});

// =============================================
// FOND DE LA TOILE
// =============================================

document.querySelectorAll(".background-option").forEach(button => {
  button.addEventListener("click", () => {
    currentBackground = button.dataset.background;

    document.querySelectorAll(".background-option").forEach(option => {
      option.classList.toggle(
        "selected",
        option === button
      );
    });

    canvasStage.classList.remove(
      "transparent",
      "dark-background"
    );

    if (currentBackground === "transparent") {
      canvasStage.classList.add("transparent");
    }

    if (currentBackground === "dark") {
      canvasStage.classList.add("dark-background");
    }

    showToast("Fond de toile modifié");
  });
});

// =============================================
// COORDONNÉES
// =============================================

function getPointerPosition(event) {
  const rect = canvas.getBoundingClientRect();

  return {
    x: (event.clientX - rect.left) * WIDTH / rect.width,
    y: (event.clientY - rect.top) * HEIGHT / rect.height
  };
}

function clampPoint(point) {
  return {
    x: Math.max(0, Math.min(WIDTH, point.x)),
    y: Math.max(0, Math.min(HEIGHT, point.y))
  };
}

// =============================================
// CONFIGURATION DU PINCEAU
// =============================================

function configureBrush(context) {
  context.lineWidth = currentSize;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.globalAlpha = currentOpacity / 100;

  if (currentTool === "eraser") {
    context.globalCompositeOperation = "destination-out";
  } else {
    context.globalCompositeOperation = "source-over";
    context.strokeStyle = currentColor;
    context.fillStyle = currentColor;
  }
}

// =============================================
// DESSIN D'UN POINT
// =============================================

function drawDot(context, point) {
  configureBrush(context);

  context.beginPath();

  context.arc(
    point.x,
    point.y,
    currentSize / 2,
    0,
    Math.PI * 2
  );

  context.fill();

  resetContext(context);
}

// =============================================
// DESSIN LIBRE
// =============================================

function drawFreehand(context, from, to) {
  configureBrush(context);

  context.beginPath();
  context.moveTo(from.x, from.y);
  context.lineTo(to.x, to.y);
  context.stroke();

  resetContext(context);
}

function resetContext(context) {
  context.globalAlpha = 1;
  context.globalCompositeOperation = "source-over";
}

// =============================================
// FORMES
// =============================================

function drawShape(context, tool, start, end) {
  context.save();

  context.globalAlpha = currentOpacity / 100;
  context.strokeStyle = currentColor;
  context.lineWidth = currentSize;
  context.lineCap = "round";
  context.lineJoin = "round";

  const width = end.x - start.x;
  const height = end.y - start.y;

  context.beginPath();

  if (tool === "line") {
    context.moveTo(start.x, start.y);
    context.lineTo(end.x, end.y);
  }

  if (tool === "rect") {
    context.rect(
      start.x,
      start.y,
      width,
      height
    );
  }

  if (tool === "ellipse") {
    context.ellipse(
      start.x + width / 2,
      start.y + height / 2,
      Math.abs(width / 2),
      Math.abs(height / 2),
      0,
      0,
      Math.PI * 2
    );
  }

  context.stroke();
  context.restore();
}

// =============================================
// DÉBUT DU DESSIN
// =============================================

canvas.addEventListener("pointerdown", event => {
  if (event.button !== 0 && event.pointerType === "mouse") {
    return;
  }

  if (isDrawing) return;

  const point = clampPoint(getPointerPosition(event));

  if (currentTool === "eyedropper") {
    pickColor(point);
    return;
  }

  const layer = getActiveLayer();

  if (!layer) {
    showToast("Aucun calque disponible");
    return;
  }

  // Si le calque est masqué, on le réactive.
  if (!layer.visible) {
    layer.visible = true;
    renderLayers();
    showToast("Calque réactivé");
  }

  isDrawing = true;
  pointerId = event.pointerId;

  startPoint = point;
  lastPoint = point;

  // Sauvegarde de l'état initial du calque.
  originalImage = layer.ctx.getImageData(
    0,
    0,
    WIDTH,
    HEIGHT
  );

  canvas.setPointerCapture(event.pointerId);

  if (
    currentTool === "brush" ||
    currentTool === "pencil" ||
    currentTool === "eraser"
  ) {
    drawDot(layer.ctx, point);
    updateComposite();
  }
});

// =============================================
// DÉPLACEMENT DU PINCEAU
// =============================================

canvas.addEventListener("pointermove", event => {
  if (!isDrawing || event.pointerId !== pointerId) {
    return;
  }

  const layer = getActiveLayer();

  if (!layer) return;

  const point = clampPoint(getPointerPosition(event));

  if (
    currentTool === "brush" ||
    currentTool === "pencil" ||
    currentTool === "eraser"
  ) {
    drawFreehand(
      layer.ctx,
      lastPoint,
      point
    );

    lastPoint = point;

    updateComposite();
    return;
  }

  // Prévisualisation des formes sur le canvas d'affichage.
  // Le calque original reste intact jusqu'au relâchement.

  updateComposite();

  drawShape(
    ctx,
    currentTool,
    startPoint,
    point
  );
});

// =============================================
// FIN DU DESSIN
// =============================================

function finishDrawing(event) {
  if (!isDrawing) return;

  if (event && event.pointerId !== pointerId) {
    return;
  }

  const layer = getActiveLayer();

  if (layer) {
    const point = event
      ? clampPoint(getPointerPosition(event))
      : lastPoint;

    if (
      currentTool === "line" ||
      currentTool === "rect" ||
      currentTool === "ellipse"
    ) {
      drawShape(
        layer.ctx,
        currentTool,
        startPoint,
        point
      );
    }

    updateComposite();

    saveHistory();
    renderLayers();
  }

  isDrawing = false;
  startPoint = null;
  lastPoint = null;
  originalImage = null;
  pointerId = null;
}

canvas.addEventListener("pointerup", finishDrawing);

// =============================================
// ANNULATION D'UN GESTE INTERROMPU
// =============================================

function cancelDrawing(event) {
  if (!isDrawing) return;

  if (
    event &&
    pointerId !== null &&
    event.pointerId !== pointerId
  ) {
    return;
  }

  const layer = getActiveLayer();

  if (layer && originalImage) {
    layer.ctx.putImageData(
      originalImage,
      0,
      0
    );
  }

  isDrawing = false;
  startPoint = null;
  lastPoint = null;
  originalImage = null;
  pointerId = null;

  updateComposite();
}

canvas.addEventListener("pointercancel", cancelDrawing);

// =============================================
// PIPETTE
// =============================================

function pickColor(point) {
  updateComposite();

  const x = Math.floor(point.x);
  const y = Math.floor(point.y);

  const pixel = ctx.getImageData(
    x,
    y,
    1,
    1
  ).data;

  if (pixel[3] === 0) {
    showToast("Aucune couleur à cet endroit");
    return;
  }

  currentColor = "#" + [pixel[0], pixel[1], pixel[2]]
    .map(value => value.toString(16).padStart(2, "0"))
    .join("");

  updateColorInterface();

  selectTool("brush");

  showToast("Couleur récupérée");
}

// =============================================
// AFFICHAGE DES CALQUES
// =============================================

function renderLayers() {
  layersList.innerHTML = "";

  [...layers].reverse().forEach(layer => {
    const item = document.createElement("div");

    item.className = "layer-item";

    if (layer.id === activeLayerId) {
      item.classList.add("active");
    }

    // Bouton de sélection.
    const selectButton = document.createElement("button");

    selectButton.className = "layer-select";
    selectButton.type = "button";

    const thumbnail = document.createElement("span");

    thumbnail.className = "layer-thumb";

    const thumbnailCanvas = document.createElement("canvas");

    thumbnailCanvas.width = 54;
    thumbnailCanvas.height = 54;

    const thumbnailContext = thumbnailCanvas.getContext("2d");

    thumbnailContext.drawImage(
      layer.canvas,
      0,
      0,
      54,
      54
    );

    thumbnail.appendChild(thumbnailCanvas);

    const name = document.createElement("span");

    name.textContent = layer.name;

    selectButton.append(thumbnail, name);

    selectButton.addEventListener("click", () => {
      activeLayerId = layer.id;
      renderLayers();
    });

    // Bouton de visibilité.
    const eyeButton = document.createElement("button");

    eyeButton.className = "layer-eye";
    eyeButton.type = "button";

    eyeButton.textContent = layer.visible ? "◉" : "○";

    eyeButton.title = layer.visible
      ? "Masquer le calque"
      : "Afficher le calque";

    if (!layer.visible) {
      eyeButton.classList.add("hidden");
    }

    eyeButton.addEventListener("click", () => {
      layer.visible = !layer.visible;

      updateComposite();
      renderLayers();
      saveHistory();

      showToast(
        layer.visible
          ? "Calque affiché"
          : "Calque masqué"
      );
    });

    item.append(selectButton, eyeButton);

    layersList.appendChild(item);
  });

  updateComposite();
}

// =============================================
// AJOUTER UN CALQUE
// =============================================

document.getElementById("addLayerBtn").addEventListener("click", () => {
  const layer = createLayer(`Calque ${nextLayerId}`);

  layers.push(layer);
  activeLayerId = layer.id;

  renderLayers();
  saveHistory();

  showToast("Nouveau calque ajouté");
});

// =============================================
// EFFACER LE CALQUE ACTIF
// =============================================

document.getElementById("clearBtn").addEventListener("click", () => {
  const layer = getActiveLayer();

  if (!layer) return;

  layer.ctx.clearRect(
    0,
    0,
    WIDTH,
    HEIGHT
  );

  updateComposite();
  renderLayers();
  saveHistory();

  showToast("Calque effacé");
});

// =============================================
// HISTORIQUE
// =============================================

function createSnapshot() {
  return {
    activeLayerId,

    layers: layers.map(layer => ({
      id: layer.id,
      name: layer.name,
      visible: layer.visible,

      image: layer.ctx.getImageData(
        0,
        0,
        WIDTH,
        HEIGHT
      )
    }))
  };
}

function restoreSnapshot(snapshot) {
  layers = snapshot.layers.map(saved => {
    const layer = createLayer(
      saved.name,
      saved.id
    );

    layer.visible = saved.visible;

    layer.ctx.putImageData(
      saved.image,
      0,
      0
    );

    return layer;
  });

  activeLayerId = snapshot.activeLayerId;

  nextLayerId = Math.max(
    1,
    ...layers.map(layer => layer.id + 1)
  );

  renderLayers();
  updateComposite();
}

function saveHistory() {
  undoStack.push(createSnapshot());

  // Limitation pour éviter une utilisation excessive de mémoire.
  if (undoStack.length > 12) {
    undoStack.shift();
  }

  redoStack = [];

  updateHistoryButtons();
}

function undo() {
  if (undoStack.length <= 1) return;

  redoStack.push(undoStack.pop());

  restoreSnapshot(
    undoStack[undoStack.length - 1]
  );

  updateHistoryButtons();

  showToast("Action annulée");
}

function redo() {
  if (redoStack.length === 0) return;

  const snapshot = redoStack.pop();

  undoStack.push(snapshot);

  restoreSnapshot(snapshot);

  updateHistoryButtons();

  showToast("Action rétablie");
}

function updateHistoryButtons() {
  undoBtn.disabled = undoStack.length <= 1;
  redoBtn.disabled = redoStack.length === 0;

  undoBtn.style.opacity = undoBtn.disabled ? ".4" : "1";
  redoBtn.style.opacity = redoBtn.disabled ? ".4" : "1";
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);

// =============================================
// ZOOM
// =============================================

function updateZoom() {
  canvasStage.style.width = `${zoom}%`;

  document.getElementById("zoomValue").textContent =
    `${zoom}%`;
}

document.getElementById("zoomIn").addEventListener("click", () => {
  zoom = Math.min(150, zoom + 10);
  updateZoom();
});

document.getElementById("zoomOut").addEventListener("click", () => {
  zoom = Math.max(30, zoom - 10);
  updateZoom();
});

document.getElementById("resetZoom").addEventListener("click", () => {
  zoom = 100;
  updateZoom();
});

// =============================================
// GRILLE
// =============================================

document.getElementById("gridBtn").addEventListener("click", event => {
  showGrid = !showGrid;

  canvasStage.classList.toggle(
    "grid-on",
    showGrid
  );

  event.currentTarget.classList.toggle(
    "active",
    showGrid
  );
});

// =============================================
// EXPORT PNG
// =============================================

function exportPNG() {
  const exportCanvas = document.createElement("canvas");

  exportCanvas.width = WIDTH;
  exportCanvas.height = HEIGHT;

  const exportContext = exportCanvas.getContext("2d");

  // Fond blanc.
  if (currentBackground === "white") {
    exportContext.fillStyle = "#ffffff";

    exportContext.fillRect(
      0,
      0,
      WIDTH,
      HEIGHT
    );
  }

  // Fond sombre.
  if (currentBackground === "dark") {
    exportContext.fillStyle = "#252630";

    exportContext.fillRect(
      0,
      0,
      WIDTH,
      HEIGHT
    );
  }

  // Fond transparent : aucun remplissage.

  layers.forEach(layer => {
    if (layer.visible) {
      exportContext.drawImage(
        layer.canvas,
        0,
        0
      );
    }
  });

  const projectName = document
    .getElementById("projectName")
    .value
    .trim()
    .replace(/[\\/:*?"<>|]/g, "-") || "dessin";

  exportCanvas.toBlob(blob => {
    if (!blob) {
      showToast("Erreur pendant l'exportation");
      return;
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `${projectName}.png`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);

    showToast("Image PNG exportée !");
  }, "image/png");
}

document.getElementById("exportBtn").addEventListener("click", exportPNG);

// =============================================
// RACCOURCIS CLAVIER
// =============================================

document.addEventListener("keydown", event => {
  const target = event.target;

  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement
  ) {
    return;
  }

  if (
    (event.ctrlKey || event.metaKey) &&
    event.key.toLowerCase() === "z"
  ) {
    event.preventDefault();

    if (event.shiftKey) {
      redo();
    } else {
      undo();
    }

    return;
  }

  if (
    (event.ctrlKey || event.metaKey) &&
    event.key.toLowerCase() === "y"
  ) {
    event.preventDefault();
    redo();
    return;
  }

  if (event.ctrlKey || event.metaKey || event.altKey) {
    return;
  }

  const shortcuts = {
    b: "brush",
    p: "pencil",
    e: "eraser",
    l: "line",
    r: "rect",
    o: "ellipse",
    i: "eyedropper"
  };

  const tool = shortcuts[event.key.toLowerCase()];

  if (tool) {
    selectTool(tool);
  }
});

// =============================================
// LANCEMENT
// =============================================

canvasStage.classList.add("grid-on");

initialize();

