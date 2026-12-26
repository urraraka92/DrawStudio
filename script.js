
const canvas = document.getElementById("drawingCanvas");
const ctx = canvas.getContext("2d");

const $ = id => document.getElementById(id);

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

const toolNames = {
  brush: "Pinceau",
  pencil: "Crayon",
  eraser: "Gomme",
  line: "Ligne",
  rect: "Rectangle",
  circle: "Cercle",
  fill: "Remplir",
  eyedropper: "Pipette"
};

// INITIALISATION

function initializeCanvas() {
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  saveHistory();
  updateColor();
}

initializeCanvas();

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(showToast.timeout);
  showToast.timeout = setTimeout(() => {
    toast.classList.remove("show");
  }, 2200);
}

// HISTORIQUE

function saveHistory() {
  if (historyIndex < history.length - 1) {
    history = history.slice(0, historyIndex + 1);
  }

  history.push(ctx.getImageData(0, 0, canvas.width, canvas.height));

  if (history.length > 40) {
    history.shift();
  }

  historyIndex = history.length - 1;
}

function undo() {
  if (historyIndex <= 0) return;

  historyIndex--;
  ctx.putImageData(history[historyIndex], 0, 0);
}

function redo() {
  if (historyIndex >= history.length - 1) return;

  historyIndex++;
  ctx.putImageData(history[historyIndex], 0, 0);
}

$("undoBtn").addEventListener("click", undo);
$("redoBtn").addEventListener("click", redo);

// OUTILS

document.querySelectorAll(".tool").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tool").forEach(item => {
      item.classList.remove("active");
    });

    button.classList.add("active");

    currentTool = button.dataset.tool;
    $("currentTool").textContent = toolNames[currentTool];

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

// ÉPAISSEUR ET OPACITÉ

$("brushSize").addEventListener("input", event => {
  brushSize = Number(event.target.value);
  $("sizeValue").textContent = brushSize + " px";
});

$("opacity").addEventListener("input", event => {
  opacity = Number(event.target.value) / 100;
  $("opacityValue").textContent = event.target.value + "%";
});

// STYLE DU PINCEAU

$("brushStyle").addEventListener("change", () => {
  showToast("Style du pinceau modifié");
});

document.querySelectorAll(".shape-option").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".shape-option").forEach(item => {
      item.classList.remove("active");
    });

    button.classList.add("active");
    shapeMode = button.dataset.shape;
  });
});

// COORDONNÉES DU CANVAS

function getPosition(event) {
  const rect = canvas.getBoundingClientRect();

  return {
    x: (event.clientX - rect.left) * canvas.width / rect.width,
    y: (event.clientY - rect.top) * canvas.height / rect.height
  };
}

// CONFIGURATION DU DESSIN

function configureBrush() {
  ctx.globalAlpha = opacity;
  ctx.lineWidth = currentTool === "pencil"
    ? Math.max(1, brushSize * 0.45)
    : brushSize;

  ctx.lineCap =
    $("brushStyle").value === "round" ? "round" : "square";

  ctx.lineJoin = "round";
  ctx.strokeStyle = currentColor;
  ctx.fillStyle = currentColor;
  ctx.globalCompositeOperation =
    currentTool === "eraser" ? "destination-out" : "source-over";
}

// DÉBUT DU DESSIN

canvas.addEventListener("pointerdown", event => {
  event.preventDefault();

  const pos = getPosition(event);

  startX = pos.x;
  startY = pos.y;
  previousX = pos.x;
  previousY = pos.y;

  if (currentTool === "fill") {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = currentColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    saveHistory();
    return;
  }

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
          .map(value => value.toString(16).padStart(2, "0"))
          .join("");

      updateColor();
    }

    return;
  }

  isDrawing = true;
  canvas.setPointerCapture(event.pointerId);

  configureBrush();

  if (["line", "rect", "circle"].includes(currentTool)) {
    snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
  } else {
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineTo(pos.x + 0.01, pos.y + 0.01);
    ctx.stroke();
  }
});

// DESSIN EN COURS

canvas.addEventListener("pointermove", event => {
  if (!isDrawing) return;

  const pos = getPosition(event);

  configureBrush();

  if (["line", "rect", "circle"].includes(currentTool)) {
    drawShapePreview(pos.x, pos.y);
    return;
  }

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

// FORMES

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

    ctx.rect(startX, startY, width, height);

    if (shapeMode === "fill") {
      ctx.fill();
    } else {
      ctx.stroke();
    }
  }

  if (currentTool === "circle") {
    const radius = Math.sqrt(
      (x - startX) ** 2 + (y - startY) ** 2
    );

    ctx.arc(startX, startY, radius, 0, Math.PI * 2);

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

// EFFACER TOUT

$("clearBtn").addEventListener("click", () => {
  if (!confirm("Veux-tu vraiment effacer tout ton dessin ?")) {
    return;
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  saveHistory();
  showToast("Canvas nettoyé !");
});

// FOND BLANC

$("bgBtn").addEventListener("click", () => {
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = "source-over";

  saveHistory();
  showToast("Fond blanc ajouté !");
});

// EXPORTATION PNG

function exportDrawing() {
  const link = document.createElement("a");

  const projectName = $("projectName").value
    .trim()
    .replace(/[^a-z0-9-_]/gi, "_") || "mon_dessin";

  link.download = projectName + ".png";
  link.href = canvas.toDataURL("image/png");
  link.click();

  showToast("Ton dessin a été exporté !");
}

$("exportBtn").addEventListener("click", exportDrawing);

// ZOOM

function updateZoom() {
  $("zoomValue").textContent = zoom + "%";

  const card = document.querySelector(".canvas-card");
  card.style.transform = `scale(${zoom / 100})`;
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
  const isTyping =
    event.target.tagName === "INPUT" ||
    event.target.tagName === "TEXTAREA" ||
    event.target.tagName === "SELECT";

  if (isTyping) return;

  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
    event.preventDefault();
    undo();
  }

  if (
    (event.ctrlKey || event.metaKey) &&
    event.key.toLowerCase() === "y"
  ) {
    event.preventDefault();
    redo();
  }

  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
    event.preventDefault();
    exportDrawing();
  }

  if (event.key === "Escape") {
    stopDrawing();
  }
});

// FIN

showToast("Bienvenue dans DrawStudio !");
