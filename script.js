
"use strict";

// =============================================
// DRAWSTUDIO PRO — SCRIPT COMPLET CORRIGÉ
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

let currentTool = "brush";
let currentColor = "#9065ff";
let currentSize = 12;
let currentOpacity = 100;
let currentBackground = "white";

let zoom = 100;
let showGrid = true;

let layers = [];
let activeLayerId = 1;
let nextLayerId = 1;

let isDrawing = false;
let startPoint = null;
let lastPoint = null;
let savedLayerImage = null;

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

  const layerId = id ?? nextLayerId++;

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
}

initialize();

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
// SÉLECTION DES OUTILS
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
// COORDONNÉES DU DESSIN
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
// MISE À JOUR DU CANVAS PRINCIPAL
// =============================================

function updateComposite() {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);

  layers.forEach(layer => {
    if (layer.visible) {
      ctx.drawImage(layer.canvas, 0, 0);
    }
  });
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
// DÉBUT DU DESSIN
// =============================================

canvas.addEventListener("pointerdown", event => {
  if (event.button !== 0 && event.pointerType === "mouse") {
    return;
  }

  if (currentTool === "eyedropper") {
    const point = clampPoint(getPointerPosition(event));
    pickColor(point);
    return;
  }

  const layer = getActiveLayer();

  if (!layer) {
    showToast("Aucun calque sélectionné");
    return;
  }

  // CORRECTION : réactivation automatique
  // si le calque sélectionné était masqué.

  if (!layer.visible) {
    layer.visible = true;
    renderLayers();
    showToast("Calque réactivé");
  }

  const point = clampPoint(getPointerPosition(event));

  isDrawing = true;
  startPoint = point;
  lastPoint = point;

  savedLayerImage = layer.ctx.getImageData(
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
  }

  updateComposite();
});

// =============================================
// DESSIN EN TEMPS RÉEL
// =============================================

canvas.addEventListener("pointermove", event => {
  if (!isDrawing) return;

  const layer = getActiveLayer();

  if (!layer) return;

  const point = clampPoint(getPointerPosition(event));

  if (
    currentTool === "brush" ||
    currentTool === "pencil" ||
    currentTool === "eraser"
  ) {
    drawFreehand(layer.ctx, lastPoint, point);
    lastPoint = point;
  } else {
    previewShape(layer, point);
  }

  // Affichage immédiat du dessin.
  updateComposite();
});

// =============================================
// FIN DU DESSIN
// =============================================

function finishDrawing(event) {
  if (!isDrawing) return;

  const layer = getActiveLayer();

  if (layer && startPoint && savedLayerImage) {
    const point = clampPoint(getPointerPosition(event));

    if (
      currentTool === "line" ||
      currentTool === "rect" ||
      currentTool === "ellipse"
    ) {
      layer.ctx.putImageData(savedLayerImage, 0, 0);

      drawShape(
        layer.ctx,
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
  savedLayerImage = null;
}

canvas.addEventListener("pointerup", finishDrawing);

canvas.addEventListener("pointercancel", () => {
  if (!isDrawing) return;

  const layer = getActiveLayer();

  if (layer && savedLayerImage) {
    layer.ctx.putImageData(savedLayerImage, 0, 0);
  }

  isDrawing = false;
  startPoint = null;
  lastPoint = null;
  savedLayerImage = null;

  updateComposite();
});

canvas.addEventListener("lostpointercapture", () => {
  if (isDrawing) {
    const layer = getActiveLayer();

    if (layer && savedLayerImage) {
      layer.ctx.putImageData(savedLayerImage, 0, 0);
    }

    isDrawing = false;
    startPoint = null;
    lastPoint = null;
    savedLayerImage = null;

    updateComposite();
  }
});

// =============================================
// PINCEAU ET CRAYON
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

  context.globalAlpha = 1;
  context.globalCompositeOperation = "source-over";
}

function drawFreehand(context, from, to) {
  configureBrush(context);

  context.beginPath();

  context.moveTo(from.x, from.y);
  context.lineTo(to.x, to.y);

  context.stroke();

  context.globalAlpha = 1;
  context.globalCompositeOperation = "source-over";
}

// =============================================
// FORMES GÉOMÉTRIQUES
// =============================================

function drawShape(context, start, end) {
  context.save();

  context.globalAlpha = currentOpacity / 100;
  context.strokeStyle = currentColor;
  context.lineWidth = currentSize;
  context.lineCap = "round";
  context.lineJoin = "round";

  const width = end.x - start.x;
  const height = end.y - start.y;

  context.beginPath();

  if (currentTool === "line") {
    context.moveTo(start.x, start.y);
    context.lineTo(end.x, end.y);
  }

  if (currentTool === "rect") {
    context.rect(
      start.x,
      start.y,
      width,
      height
    );
  }

  if (currentTool === "ellipse") {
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

function previewShape(layer, point) {
  layer.ctx.putImageData(savedLayerImage, 0, 0);

  drawShape(
    layer.ctx,
    startPoint,
    point
  );
}

// =============================================
// PIPETTE
// =============================================

function pickColor(point) {
  const composite = document.createElement("canvas");

  composite.width = WIDTH;
  composite.height = HEIGHT;

  const compositeContext = composite.getContext("2d");

  layers.forEach(layer => {
    if (layer.visible) {
      compositeContext.drawImage(layer.canvas, 0, 0);
    }
  });

  const x = Math.floor(point.x);
  const y = Math.floor(point.y);

  const pixel = compositeContext.getImageData(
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

  saveHistory();
  renderLayers();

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

  saveHistory();
  renderLayers();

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

  renderLayers();
}

function saveHistory() {
  undoStack.push(createSnapshot());

  if (undoStack.length > 15) {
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

document.getElementById("gridBtn").addEventListener("click", event => {
  showGrid = !showGrid;

  canvasStage.classList.toggle("grid-on", showGrid);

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

  if (currentBackground === "white") {
    exportContext.fillStyle = "#ffffff";

    exportContext.fillRect(
      0,
      0,
      WIDTH,
      HEIGHT
    );
  }

  if (currentBackground === "dark") {
    exportContext.fillStyle = "#252630";

    exportContext.fillRect(
      0,
      0,
      WIDTH,
      HEIGHT
    );
  }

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

    link.download = `${projectName}.png`;
    link.href = url;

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
document.getElementById("saveBtn").addEventListener("click", exportPNG);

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
// FINALISATION
// =============================================

canvasStage.classList.add("grid-on");

renderLayers();
updateComposite();
updateHistoryButtons();
updateColorInterface();
updateBrushInterface();
updateZoom();

console.log("DrawStudio Pro est prêt !");
