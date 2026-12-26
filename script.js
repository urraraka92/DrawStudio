
const $ = id => document.getElementById(id);

const display = $("displayCanvas");
const displayCtx = display.getContext("2d");

const WIDTH = 1200;
const HEIGHT = 800;

let layers = [];
let activeLayerId = 1;
let nextLayerId = 2;

let currentTool = "brush";
let currentColor = "#171717";
let brushSize = 8;
let opacity = 1;
let shapeMode = "stroke";
let zoom = 100;

let drawing = false;
let startX = 0;
let startY = 0;
let previousX = 0;
let previousY = 0;
let shapeSnapshot = null;

let history = [];
let historyIndex = -1;
let saveTimer = null;

const tools = {
  brush: { name: "Pinceau", icon: "✎" },
  pencil: { name: "Crayon", icon: "✏" },
  eraser: { name: "Gomme", icon: "◩" },
  line: { name: "Ligne", icon: "／" },
  rect: { name: "Rectangle", icon: "▱" },
  circle: { name: "Cercle", icon: "◯" },
  fill: { name: "Pot de peinture", icon: "▧" },
  eyedropper: { name: "Pipette", icon: "⌖" }
};

// --------------------------------
// UTILITAIRES
// --------------------------------

function makeCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  return canvas;
}

function createLayer(name) {
  return {
    id: nextLayerId++,
    name,
    canvas: makeCanvas(),
    visible: true,
    opacity: 1
  };
}

function getActiveLayer() {
  return layers.find(layer => layer.id === activeLayerId);
}

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(showToast.timer);

  showToast.timer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2300);
}

function updateStatus(message) {
  $("saveStatus").textContent = "● " + message;
}

// --------------------------------
// INITIALISATION
// --------------------------------

function initialize() {
  layers = [createLayer("Layer 1")];
  activeLayerId = layers[0].id;

  renderLayers();
  renderCanvas();
  saveHistory();

  showToast("Welcome to DrawStudio Ultimate");
}

initialize();

// --------------------------------
// AFFICHAGE DES CALQUES
// --------------------------------

function renderLayers() {
  const list = $("layerList");
  list.innerHTML = "";

  [...layers].reverse().forEach(layer => {
    const item = document.createElement("div");

    item.className =
      "layer-item" +
      (layer.id === activeLayerId ? " active" : "");

    const thumb = document.createElement("div");
    thumb.className = "layer-thumb";
    thumb.textContent = "✦";

    const name = document.createElement("span");
    name.className = "layer-name";
    name.textContent = layer.name;

    const eye = document.createElement("button");
    eye.className = "layer-eye";
    eye.textContent = layer.visible ? "◉" : "○";
    eye.title = layer.visible ? "Masquer" : "Afficher";

    eye.addEventListener("click", event => {
      event.stopPropagation();

      layer.visible = !layer.visible;

      renderLayers();
      renderCanvas();
      saveHistory();
    });

    item.append(thumb, name, eye);

    item.addEventListener("click", () => {
      activeLayerId = layer.id;
      renderLayers();
    });

    list.appendChild(item);
  });
}

// --------------------------------
// COMPOSITION DES CALQUES
// --------------------------------

let whiteBackground = true;

function renderCanvas() {
  displayCtx.clearRect(0, 0, WIDTH, HEIGHT);

  if (whiteBackground) {
    displayCtx.fillStyle = "#FFFFFF";
    displayCtx.fillRect(0, 0, WIDTH, HEIGHT);
  }

  layers.forEach(layer => {
    if (!layer.visible) return;

    displayCtx.globalAlpha = layer.opacity;
    displayCtx.drawImage(layer.canvas, 0, 0);
  });

  displayCtx.globalAlpha = 1;
  displayCtx.globalCompositeOperation = "source-over";
}

// --------------------------------
// HISTORIQUE COMPLET DES CALQUES
// --------------------------------

function makeSnapshot() {
  return {
    activeLayerId,
    whiteBackground,
    layers: layers.map(layer => ({
      id: layer.id,
      name: layer.name,
      visible: layer.visible,
      opacity: layer.opacity,
      image: layer.canvas.toDataURL("image/png")
    }))
  };
}

function saveHistory() {
  history = history.slice(0, historyIndex + 1);

  history.push(makeSnapshot());

  if (history.length > 20) {
    history.shift();
  }

  historyIndex = history.length - 1;
  updateStatus("Modifications prêtes");
}

function restoreSnapshot(snapshot) {
  layers = [];

  const images = snapshot.layers.map(data => {
    return new Promise(resolve => {
      const canvas = makeCanvas();
      const context = canvas.getContext("2d");
      const image = new Image();

      image.onload = () => {
        context.drawImage(image, 0, 0);
        resolve({
          id: data.id,
          name: data.name,
          visible: data.visible,
          opacity: data.opacity,
          canvas
        });
      };

      image.src = data.image;
    });
  });

  return Promise.all(images).then(restored => {
    layers = restored;
    activeLayerId = snapshot.activeLayerId;
    whiteBackground = snapshot.whiteBackground;

    nextLayerId = Math.max(
      1,
      ...layers.map(layer => layer.id + 1)
    );

    renderLayers();
    renderCanvas();
    updateBackgroundButtons();
  });
}

async function undo() {
  if (historyIndex <= 0) {
    showToast("Aucune action à annuler");
    return;
  }

  historyIndex--;
  await restoreSnapshot(history[historyIndex]);
  updateStatus("Historique restauré");
}

async function redo() {
  if (historyIndex >= history.length - 1) {
    showToast("Aucune action à rétablir");
    return;
  }

  historyIndex++;
  await restoreSnapshot(history[historyIndex]);
  updateStatus("Action rétablie");
}

$("undoBtn").addEventListener("click", undo);
$("redoBtn").addEventListener("click", redo);

// --------------------------------
// CALQUES
// --------------------------------

$("addLayerBtn").addEventListener("click", () => {
  const layer = createLayer(
    "Layer " + nextLayerId
  );

  layers.push(layer);
  activeLayerId = layer.id;

  renderLayers();
  renderCanvas();
  saveHistory();

  showToast("Nouveau calque ajouté");
});

$("deleteLayerBtn").addEventListener("click", () => {
  if (layers.length <= 1) {
    showToast("Il faut conserver au moins un calque");
    return;
  }

  const index = layers.findIndex(
    layer => layer.id === activeLayerId
  );

  layers.splice(index, 1);

  activeLayerId = layers[
    Math.max(0, index - 1)
  ].id;

  renderLayers();
  renderCanvas();
  saveHistory();

  showToast("Calque supprimé");
});

$("renameLayerBtn").addEventListener("click", () => {
  const layer = getActiveLayer();
  if (!layer) return;

  const name = prompt("Nom du calque :", layer.name);

  if (name && name.trim()) {
    layer.name = name.trim();
    renderLayers();
    saveHistory();
  }
});

// --------------------------------
// OUTILS
// --------------------------------

document.querySelectorAll(".tool").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tool").forEach(item => {
      item.classList.remove("active");
    });

    button.classList.add("active");

    currentTool = button.dataset.tool;

    $("currentTool").textContent =
      tools[currentTool].name;

    $("toolSymbol").textContent =
      tools[currentTool].icon;

    display.style.cursor =
      currentTool === "eyedropper" ? "copy" :
      currentTool === "fill" ? "cell" :
      "crosshair";
  });
});

// --------------------------------
// COULEURS
// --------------------------------

function updateColor() {
  $("colorPreview").style.background = currentColor;
  $("hexValue").textContent = currentColor.toUpperCase();
  $("colorPicker").value = currentColor;
}

$("colorPicker").addEventListener("input", event => {
  currentColor = event.target.value;
  updateColor();
});

document.querySelectorAll(".palette button").forEach(button => {
  button.addEventListener("click", () => {
    currentColor = button.dataset.color;
    updateColor();
  });
});

// --------------------------------
// RÉGLAGES
// --------------------------------

$("brushSize").addEventListener("input", event => {
  brushSize = Number(event.target.value);
  $("sizeValue").textContent = brushSize + " px";
});

$("opacity").addEventListener("input", event => {
  opacity = Number(event.target.value) / 100;
  $("opacityValue").textContent = event.target.value + "%";
});

document.querySelectorAll(".shape-mode").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".shape-mode").forEach(item => {
      item.classList.remove("active");
    });

    button.classList.add("active");
    shapeMode = button.dataset.shape;
  });
});

// --------------------------------
// COORDONNÉES ET PINCEAU
// --------------------------------

function getPosition(event) {
  const rect = display.getBoundingClientRect();

  return {
    x: (event.clientX - rect.left) * WIDTH / rect.width,
    y: (event.clientY - rect.top) * HEIGHT / rect.height
  };
}

function configureBrush(context) {
  context.globalAlpha = opacity;

  context.lineWidth =
    currentTool === "pencil"
      ? Math.max(1, brushSize * 0.45)
      : brushSize;

  context.lineCap =
    $("brushStyle").value === "round"
      ? "round"
      : "square";

  context.lineJoin = "round";
  context.strokeStyle = currentColor;
  context.fillStyle = currentColor;

  context.globalCompositeOperation =
    currentTool === "eraser"
      ? "destination-out"
      : "source-over";
}

// --------------------------------
// POT DE PEINTURE : REMPLISSAGE
// --------------------------------

function floodFill(canvas, x, y, color) {
  const context = canvas.getContext("2d");

  const imageData = context.getImageData(
    0, 0, WIDTH, HEIGHT
  );

  const data = imageData.data;

  const px = Math.floor(x);
  const py = Math.floor(y);

  if (px < 0 || px >= WIDTH || py < 0 || py >= HEIGHT) {
    return false;
  }

  const start = (py * WIDTH + px) * 4;

  const target = [
    data[start],
    data[start + 1],
    data[start + 2],
    data[start + 3]
  ];

  const hex = color.replace("#", "");

  const replacement = [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
    255
  ];

  if (
    target.every((value, i) => value === replacement[i])
  ) {
    return false;
  }

  function matches(index) {
    return (
      Math.abs(data[index] - target[0]) < 30 &&
      Math.abs(data[index + 1] - target[1]) < 30 &&
      Math.abs(data[index + 2] - target[2]) < 30 &&
      Math.abs(data[index + 3] - target[3]) < 30
    );
  }

  const stack = [[px, py]];
  let count = 0;
  const maxPixels = WIDTH * HEIGHT;

  while (stack.length && count < maxPixels) {
    const [cx, cy] = stack.pop();

    if (cx < 0 || cx >= WIDTH || cy < 0 || cy >= HEIGHT) {
      continue;
    }

    const index = (cy * WIDTH + cx) * 4;

    if (!matches(index)) continue;

    data[index] = replacement[0];
    data[index + 1] = replacement[1];
    data[index + 2] = replacement[2];
    data[index + 3] = replacement[3];

    count++;

    stack.push(
      [cx + 1, cy],
      [cx - 1, cy],
      [cx, cy + 1],
      [cx, cy - 1]
    );
  }

  context.putImageData(imageData, 0, 0);
  return true;
}

// --------------------------------
// PIPETTE
// --------------------------------

function pickColor(x, y) {
  renderCanvas();

  const pixel = displayCtx.getImageData(
    Math.floor(x),
    Math.floor(y),
    1,
    1
  ).data;

  if (pixel[3] === 0) {
    currentColor = "#FFFFFF";
  } else {
    currentColor = "#" +
      [pixel[0], pixel[1], pixel[2]]
        .map(value => value.toString(16).padStart(2, "0"))
        .join("");
  }

  updateColor();
}

// --------------------------------
// DÉBUT DU DESSIN
// --------------------------------

display.addEventListener("pointerdown", event => {
  if (event.button !== 0 && event.pointerType === "mouse") {
    return;
  }

  event.preventDefault();

  const position = getPosition(event);
  const layer = getActiveLayer();

  if (!layer || !layer.visible) {
    showToast("Sélectionne un calque visible");
    return;
  }

  startX = position.x;
  startY = position.y;
  previousX = position.x;
  previousY = position.y;

  if (currentTool === "eyedropper") {
    pickColor(position.x, position.y);
    return;
  }

  if (currentTool === "fill") {
    if (floodFill(
      layer.canvas,
      position.x,
      position.y,
      currentColor
    )) {
      renderCanvas();
      saveHistory();
    }
    return;
  }

  drawing = true;
  display.setPointerCapture(event.pointerId);

  const context = layer.canvas.getContext("2d");

  if (["line", "rect", "circle"].includes(currentTool)) {
    shapeSnapshot = context.getImageData(
      0, 0, WIDTH, HEIGHT
    );
    return;
  }

  configureBrush(context);

  context.beginPath();
  context.moveTo(position.x, position.y);
  context.lineTo(position.x + 0.01, position.y + 0.01);
  context.stroke();

  renderCanvas();
});

// --------------------------------
// DESSIN EN COURS
// --------------------------------

display.addEventListener("pointermove", event => {
  if (!drawing) return;

  const position = getPosition(event);
  const layer = getActiveLayer();

  if (!layer) return;

  const context = layer.canvas.getContext("2d");

  if (["line", "rect", "circle"].includes(currentTool)) {
    drawShape(position.x, position.y);
    return;
  }

  configureBrush(context);

  context.beginPath();
  context.moveTo(previousX, previousY);

  if (currentTool === "pencil") {
    const middleX = (previousX + position.x) / 2;
    const middleY = (previousY + position.y) / 2;

    context.quadraticCurveTo(
      previousX,
      previousY,
      middleX,
      middleY
    );
  } else {
    context.lineTo(position.x, position.y);
  }

  context.stroke();

  previousX = position.x;
  previousY = position.y;

  renderCanvas();
});

// --------------------------------
// FORMES
// --------------------------------

function drawShape(x, y) {
  const layer = getActiveLayer();
  if (!layer || !shapeSnapshot) return;

  const context = layer.canvas.getContext("2d");

  context.putImageData(shapeSnapshot, 0, 0);

  configureBrush(context);
  context.beginPath();

  if (currentTool === "line") {
    context.moveTo(startX, startY);
    context.lineTo(x, y);
  }

  if (currentTool === "rect") {
    context.rect(
      startX,
      startY,
      x - startX,
      y - startY
    );
  }

  if (currentTool === "circle") {
    const radius = Math.hypot(
      x - startX,
      y - startY
    );

    context.arc(
      startX,
      startY,
      radius,
      0,
      Math.PI * 2
    );
  }

  if (
    shapeMode === "fill" &&
    currentTool !== "line"
  ) {
    context.fill();
  } else {
    context.stroke();
  }

  renderCanvas();
}

// --------------------------------
// FIN DU DESSIN
// --------------------------------

function stopDrawing() {
  if (!drawing) return;

  drawing = false;
  shapeSnapshot = null;

  const layer = getActiveLayer();

  if (layer) {
    const context = layer.canvas.getContext("2d");

    context.globalAlpha = 1;
    context.globalCompositeOperation = "source-over";

    renderCanvas();
    saveHistory();
  }
}

display.addEventListener("pointerup", stopDrawing);
display.addEventListener("pointercancel", stopDrawing);
display.addEventListener("lostpointercapture", stopDrawing);

// --------------------------------
// EFFACER
// --------------------------------

$("clearBtn").addEventListener("click", () => {
  const layer = getActiveLayer();
  if (!layer) return;

  if (!confirm("Effacer le calque sélectionné ?")) return;

  layer.canvas.getContext("2d").clearRect(
    0, 0, WIDTH, HEIGHT
  );

  renderCanvas();
  saveHistory();

  showToast("Calque effacé");
});

// --------------------------------
// FOND DU CANVAS
// --------------------------------

function updateBackgroundButtons() {
  $("backgroundWhite").classList.toggle(
    "selected",
    whiteBackground
  );

  $("backgroundTransparent").classList.toggle(
    "selected",
    !whiteBackground
  );
}

function setBackground(value) {
  whiteBackground = value;
  renderCanvas();
  updateBackgroundButtons();
  saveHistory();
}

$("backgroundWhite").addEventListener("click", () => {
  setBackground(true);
});

$("backgroundTransparent").addEventListener("click", () => {
  setBackground(false);
});

$("whiteBgBtn").addEventListener("click", () => {
  setBackground(true);
  showToast("Fond blanc activé");
});

// --------------------------------
// ZOOM
// --------------------------------

function updateZoom() {
  $("zoomValue").textContent = zoom + "%";

  $("canvasWrapper").style.transform =
    `scale(${zoom / 100})`;
}

$("zoomIn").addEventListener("click", () => {
  zoom = Math.min(200, zoom + 10);
  updateZoom();
});

$("zoomOut").addEventListener("click", () => {
  zoom = Math.max(30, zoom - 10);
  updateZoom();
});

// --------------------------------
// EXPORT PNG
// --------------------------------

function exportPNG() {
  renderCanvas();

  const output = makeCanvas();
  const context = output.getContext("2d");

  if (whiteBackground) {
    context.fillStyle = "#FFFFFF";
    context.fillRect(0, 0, WIDTH, HEIGHT);
  }

  layers.forEach(layer => {
    if (!layer.visible) return;

    context.globalAlpha = layer.opacity;
    context.drawImage(layer.canvas, 0, 0);
  });

  context.globalAlpha = 1;

  const link = document.createElement("a");

  const name = $("projectName").value
    .trim()
    .replace(/[^a-z0-9_-]/gi, "_") || "artwork";

  link.download = name + ".png";
  link.href = output.toDataURL("image/png");
  link.click();

  showToast("PNG exporté avec succès !");
}

$("exportBtn").addEventListener("click", exportPNG);

// --------------------------------
// SAUVEGARDE DU PROJET JSON
// --------------------------------

function saveProject() {
  const project = {
    version: 1,
    name: $("projectName").value,
    width: WIDTH,
    height: HEIGHT,
    whiteBackground,
    activeLayerId,
    layers: layers.map(layer => ({
      id: layer.id,
      name: layer.name,
      visible: layer.visible,
      opacity: layer.opacity,
      image: layer.canvas.toDataURL("image/png")
    }))
  };

  const blob = new Blob(
    [JSON.stringify(project)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "drawstudio-project.json";
  link.click();

  URL.revokeObjectURL(url);

  updateStatus("Projet exporté");
  showToast("Projet sauvegardé !");
}

$("saveBtn").addEventListener("click", saveProject);

// --------------------------------
// IMPORTER UN PROJET
// --------------------------------

const importInput = document.createElement("input");

importInput.type = "file";
importInput.accept = ".json,application/json";
importInput.hidden = true;

document.body.appendChild(importInput);

$("projectName").addEventListener("contextmenu", event => {
  event.preventDefault();
  importInput.click();
});

importInput.addEventListener("change", async () => {
  const file = importInput.files[0];
  if (!file) return;

  try {
    const project = JSON.parse(await file.text());

    if (
      project.width !== WIDTH ||
      project.height !== HEIGHT ||
      !Array.isArray(project.layers) ||
      project.layers.length === 0 ||
      project.layers.length > 50
    ) {
      throw new Error("Projet invalide");
    }

    const restored = await Promise.all(
      project.layers.map(data => new Promise((resolve, reject) => {
        if (typeof data.image !== "string" ||
            !data.image.startsWith("data:image/png;base64,")) {
          reject(new Error("Image invalide"));
          return;
        }

        const image = new Image();

        image.onload = () => {
          const canvas = makeCanvas();
          canvas.getContext("2d").drawImage(image, 0, 0);

          resolve({
            id: Number(data.id),
            name: String(data.name || "Layer").slice(0, 60),
            visible: data.visible !== false,
            opacity: Math.max(0, Math.min(1, Number(data.opacity) || 0)),
            canvas
          });
        };

        image.onerror = reject;
        image.src = data.image;
      }))
    );

    if (restored.some(layer =>
      !Number.isInteger(layer.id) || layer.id <= 0
    )) {
      throw new Error("Calque invalide");
    }

    layers = restored;
    activeLayerId = layers.some(
      layer => layer.id === project.activeLayerId
    ) ? project.activeLayerId : layers[0].id;

    nextLayerId = Math.max(
      ...layers.map(layer => layer.id)
    ) + 1;

    whiteBackground = project.whiteBackground !== false;

    $("projectName").value = String(
      project.name || "Imported artwork"
    ).slice(0, 100);

    renderLayers();
    renderCanvas();
    updateBackgroundButtons();

    history = [];
    historyIndex = -1;
    saveHistory();

    showToast("Projet importé !");
  } catch (error) {
    showToast("Impossible de lire ce projet");
    console.error(error);
  }

  importInput.value = "";
});

// --------------------------------
// RACCOURCIS CLAVIER
// --------------------------------

document.addEventListener("keydown", event => {
  const target = event.target;

  const typing =
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    target.isContentEditable;

  if (typing) return;

  const modifier = event.ctrlKey || event.metaKey;

  if (modifier && event.key.toLowerCase() === "z") {
    event.preventDefault();
    undo();
  }

  if (modifier && event.key.toLowerCase() === "y") {
    event.preventDefault();
    redo();
  }

  if (modifier && event.key.toLowerCase() === "s") {
    event.preventDefault();
    saveProject();
  }

  if (event.key === "Escape") {
    stopDrawing();
  }
});

// --------------------------------
// INITIALISATION FINALE
// --------------------------------

updateColor();
updateZoom();
updateBackgroundButtons();
renderCanvas();
renderLayers();
