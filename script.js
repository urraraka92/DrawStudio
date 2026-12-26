
const canvas = document.getElementById("drawingCanvas");
const ctx = canvas.getContext("2d");

const $ = id => document.getElementById(id);

// ÉTAT DE L'APPLICATION

let currentTool = "brush";
let currentColor = "#171717";
let brushSize = 8;
let opacity = 1;
let shapeMode = "stroke";
let isDrawing = false;
let startX = 0;
let startY = 0;
let previousX = 0;
let previousY = 0;
let snapshot = null;
let zoom = 100;

let history = [];
let historyIndex = -1;

const toolInfo = {
  brush: { name: "Pinceau", icon: "✎" },
  pencil: { name: "Crayon", icon: "✏" },
  eraser: { name: "Gomme", icon: "▰" },
  line: { name: "Ligne", icon: "／" },
  rect: { name: "Rectangle", icon: "▱" },
  circle: { name: "Cercle", icon: "○" },
  fill: { name: "Remplir", icon: "▧" },
  eyedropper: { name: "Pipette", icon: "⌖" }
};

// NOTIFICATIONS

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(showToast.timeout);

  showToast.timeout = setTimeout(() => {
    toast.classList.remove("show");
  }, 2300);
}

// INITIALISATION

function initializeCanvas() {
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  saveHistory();
  updateColor();

  showToast("Bienvenue dans DrawStudio Pro !");
}

initializeCanvas();

// HISTORIQUE

function saveHistory() {
  if (historyIndex < history.length - 1) {
    history = history.slice(0, historyIndex + 1);
  }

  history.push(
    ctx.getImageData(0, 0, canvas.width, canvas.height)
  );

  if (history.length > 40) {
    history.shift();
  }

  historyIndex = history.length - 1;
}

function undo() {
  if (historyIndex <= 0) {
    showToast("Aucune action à annuler");
    return;
  }

  historyIndex--;

  ctx.putImageData(
    history[historyIndex],
    0,
    0
  );
}

function redo() {
  if (historyIndex >= history.length - 1) {
    showToast("Aucune action à rétablir");
    return;
  }

  historyIndex++;

  ctx.putImageData(
    history[historyIndex],
    0,
    0
  );
}

$("undoBtn").addEventListener("click", undo);
$("redoBtn").addEventListener("click", redo);

// SÉLECTION DES OUTILS

document.querySelectorAll(".tool-button").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tool-button").forEach(item => {
      item.classList.remove("active");
    });

    button.classList.add("active");

    currentTool = button.dataset.tool;

    $("currentTool").textContent =
      toolInfo[currentTool].name;

    $("activeToolIcon").textContent =
      toolInfo[currentTool].icon;

    canvas.style.cursor =
      currentTool === "eyedropper" ? "copy" :
      currentTool === "fill" ? "cell" :
      "crosshair";
  });
});

// COULEURS

function updateColor() {
  $("colorPreview").style.background = currentColor;
  $("hexValue").textContent = currentColor.toUpperCase();
  $("colorPicker").value = currentColor;
}

$("colorPicker").addEventListener("input", event => {
  currentColor = event.target.value;
  updateColor();
});

document.querySelectorAll("#palette button").forEach(button => {
  button.addEventListener("click", () => {
    currentColor = button.dataset.color;
    updateColor();
  });
});

// TAILLE

$("brushSize").addEventListener("input", event => {
  brushSize = Number(event.target.value);
  $("sizeValue").textContent = brushSize + " px";
});

// OPACITÉ

$("opacity").addEventListener("input", event => {
  opacity = Number(event.target.value) / 100;
  $("opacityValue").textContent = event.target.value + "%";
});

// STYLE DU PINCEAU

$("brushStyle").addEventListener("change", () => {
  showToast("Style du pinceau modifié");
});

// FORMES

document.querySelectorAll(".shape-option").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".shape-option").forEach(item => {
      item.classList.remove("active");
    });

    button.classList.add("active");
    shapeMode = button.dataset.shape;
  });
});

// COORDONNÉES

function getPosition(event) {
  const rect = canvas.getBoundingClientRect();

  return {
    x: (event.clientX - rect.left) *
      canvas.width / rect.width,

    y: (event.clientY - rect.top) *
      canvas.height / rect.height
  };
}

// CONFIGURATION DU PINCEAU

function configureBrush() {
  ctx.globalAlpha = opacity;

  ctx.lineWidth =
    currentTool === "pencil"
      ? Math.max(1, brushSize * 0.45)
      : brushSize;

  ctx.lineCap =
    $("brushStyle").value === "round"
      ? "round"
      : "square";

  ctx.lineJoin = "round";

  ctx.strokeStyle = currentColor;
  ctx.fillStyle = currentColor;

  ctx.globalCompositeOperation =
    currentTool === "eraser"
      ? "destination-out"
      : "source-over";
}

// DÉBUT DU DESSIN

canvas.addEventListener("pointerdown", event => {
  event.preventDefault();

  if (event.button !== 0 && event.pointerType === "mouse") {
    return;
  }

  const pos = getPosition(event);

  startX = pos.x;
  startY = pos.y;

  previousX = pos.x;
  previousY = pos.y;

  // REMPLISSAGE DU CANVAS

  if (currentTool === "fill") {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = currentColor;

    ctx.fillRect(
      0,
      0,
      canvas.width,
      canvas.height
    );

    saveHistory();
    return;
  }

  // PIPETTE

  if (currentTool === "eyedropper") {
    const pixel = ctx.getImageData(
      Math.floor(pos.x),
      Math.floor(pos.y),
      1,
      1
    ).data;

    if (pixel[3] > 0) {
      currentColor = "#" +
        [pixel[0], pixel[1], pixel[2]]
          .map(value =>
            value.toString(16).padStart(2, "0")
          )
          .join("");

      updateColor();
    }

    return;
  }

  isDrawing = true;

  canvas.setPointerCapture(event.pointerId);

  configureBrush();

  // SAUVEGARDE POUR LES FORMES

  if (
    ["line", "rect", "circle"].includes(currentTool)
  ) {
    snapshot = ctx.getImageData(
      0,
      0,
      canvas.width,
      canvas.height
    );

    return;
  }

  // POINT DE DÉPART

  ctx.beginPath();
  ctx.moveTo(pos.x, pos.y);
  ctx.lineTo(pos.x + 0.01, pos.y + 0.01);
  ctx.stroke();
});

// DESSIN EN TEMPS RÉEL

canvas.addEventListener("pointermove", event => {
  if (!isDrawing) return;

  const pos = getPosition(event);

  configureBrush();

  // FORMES

  if (
    ["line", "rect", "circle"].includes(currentTool)
  ) {
    drawShapePreview(pos.x, pos.y);
    return;
  }

  // CRAYON ET PINCEAU

  ctx.beginPath();
  ctx.moveTo(previousX, previousY);

  if (currentTool === "pencil") {
    const midX = (previousX + pos.x) / 2;
    const midY = (previousY + pos.y) / 2;

    ctx.quadraticCurveTo(
      previousX,
      previousY,
      midX,
      midY
    );
  } else {
    ctx.lineTo(pos.x, pos.y);
  }

  ctx.stroke();

  previousX = pos.x;
  previousY = pos.y;
});

// DESSIN DES FORMES

function drawShapePreview(x, y) {
  if (snapshot) {
    ctx.putImageData(snapshot, 0, 0);
  }

  configureBrush();

  ctx.beginPath();

  if (currentTool === "line") {
    ctx.moveTo(startX, startY);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  if (currentTool === "rect") {
    const width = x - startX;
    const height = y - startY;

    ctx.rect(
      startX,
      startY,
      width,
      height
    );

    if (shapeMode === "fill") {
      ctx.fill();
    } else {
      ctx.stroke();
    }
  }

  if (currentTool === "circle") {
    const radius = Math.hypot(
      x - startX,
      y - startY
    );

    ctx.arc(
      startX,
      startY,
      radius,
      0,
      Math.PI * 2
    );

    if (shapeMode === "fill") {
      ctx.fill();
    } else {
      ctx.stroke();
    }
  }
}

// FIN DU DESSIN

function stopDrawing() {
  if (!isDrawing) return;

  isDrawing = false;

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";

  snapshot = null;

  saveHistory();
}

canvas.addEventListener("pointerup", stopDrawing);
canvas.addEventListener("pointercancel", stopDrawing);
canvas.addEventListener("lostpointercapture", stopDrawing);

// EFFACER LE DESSIN

$("clearBtn").addEventListener("click", () => {
  const confirmed = confirm(
    "Veux-tu vraiment effacer tout ton dessin ?"
  );

  if (!confirmed) return;

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";

  ctx.fillStyle = "#FFFFFF";

  ctx.fillRect(
    0,
    0,
    canvas.width,
    canvas.height
  );

  saveHistory();

  showToast("Canvas nettoyé !");
});

// FOND BLANC

$("bgBtn").addEventListener("click", () => {
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "destination-over";

  ctx.fillStyle = "#FFFFFF";

  ctx.fillRect(
    0,
    0,
    canvas.width,
    canvas.height
  );

  ctx.globalCompositeOperation = "source-over";

  saveHistory();

  showToast("Fond blanc ajouté !");
});

// EXPORTATION PNG

function exportDrawing() {
  const link = document.createElement("a");

  const projectName =
    $("projectName").value
      .trim()
      .replace(/[^a-z0-9_-]/gi, "_") ||
    "mon_dessin";

  link.download = projectName + ".png";

  link.href = canvas.toDataURL("image/png");

  link.click();

  showToast("Exportation terminée !");
}

$("exportBtn").addEventListener("click", exportDrawing);

// ZOOM

function updateZoom() {
  $("zoomValue").textContent = zoom + "%";

  const container = document.querySelector(
    ".canvas-container"
  );

  container.style.transform =
    `scale(${zoom / 100})`;
}

$("zoomIn").addEventListener("click", () => {
  zoom = Math.min(150, zoom + 10);
  updateZoom();
});

$("zoomOut").addEventListener("click", () => {
  zoom = Math.max(50, zoom - 10);
  updateZoom();
});

// RACCOURCIS CLAVIER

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
    exportDrawing();
  }
});

// INITIALISATION FINALE

updateZoom();
updateColor();
