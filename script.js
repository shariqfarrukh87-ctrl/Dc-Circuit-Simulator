 /* =========================================
   DC CIRCUIT STUDIO
   Main JavaScript
========================================= */

const CELL = 20;
const CANVAS_WIDTH = 2400;
const CANVAS_HEIGHT = 1600;

let components = [];
let wires = [];

let selectedId = null;
let selectedWireId = null;

let placementType = null;
let activeTool = "select";

let zoom = 1;
let gridVisible = true;

let componentDragging = null;
let wireDrawing = null;

let undoStack = [];
let redoStack = [];

let simulationHasRun = false;

const circuitCanvas = document.getElementById("circuitCanvas");
const componentLayer = document.getElementById("componentLayer");
const wireLayer = document.getElementById("wireLayer");
const canvasScroll = document.getElementById("canvasScroll");

const emptyMessage = document.getElementById("emptyMessage");
const statusText = document.getElementById("statusText");

const noSelection = document.getElementById("noSelection");
const propertiesContent = document.getElementById("propertiesContent");

const propertyName = document.getElementById("propertyName");
const componentValue = document.getElementById("componentValue");
const valueUnit = document.getElementById("valueUnit");

const valueSection = document.getElementById("valueSection");
const switchSection = document.getElementById("switchSection");
const switchState = document.getElementById("switchState");
const rotationValue = document.getElementById("rotationValue");

const resultMessage = document.getElementById("resultMessage");
const resultsContent = document.getElementById("resultsContent");

const nodeResults = document.getElementById("nodeResults");
const currentResults = document.getElementById("currentResults");
const powerResults = document.getElementById("powerResults");


/* =========================================
   COMPONENT DEFINITIONS
========================================= */

const componentInfo = {
    resistor: {
        name: "Resistor",
        unit: "Ω",
        defaultValue: 1000,
        terminals: [
            { x: -2, y: 0 },
            { x: 2, y: 0 }
        ]
    },

    voltage: {
        name: "DC Voltage Source",
        unit: "V",
        defaultValue: 12,
        terminals: [
            { x: -2, y: 0 },
            { x: 2, y: 0 }
        ]
    },

    current: {
        name: "DC Current Source",
        unit: "A",
        defaultValue: 0.001,
        terminals: [
            { x: -2, y: 0 },
            { x: 2, y: 0 }
        ]
    },

    ground: {
        name: "Ground",
        unit: "",
        defaultValue: 0,
        terminals: [
            { x: 0, y: 0 }
        ]
    },

    switch: {
        name: "Switch",
        unit: "",
        defaultValue: 0,
        terminals: [
            { x: -2, y: 0 },
            { x: 2, y: 0 }
        ]
    },

    diode: {
        name: "Diode (Visual)",
        unit: "",
        defaultValue: 0,
        terminals: [
            { x: -2, y: 0 },
            { x: 2, y: 0 }
        ]
    },

    opamp: {
        name: "Operational Amplifier (Visual)",
        unit: "",
        defaultValue: 0,
        terminals: [
            { x: -2, y: 0 },
            { x: -2, y: 1 },
            { x: 2, y: 0 }
        ]
    }
};


/* =========================================
   BASIC HELPERS
========================================= */

function makeId() {
    return "id_" + Date.now() + "_" +
        Math.random().toString(36).slice(2, 8);
}

function cloneState() {
    return JSON.parse(JSON.stringify({
        components,
        wires
    }));
}

function restoreState(state) {
    components = JSON.parse(JSON.stringify(state.components));
    wires = JSON.parse(JSON.stringify(state.wires));

    selectedId = null;
    selectedWireId = null;

    simulationHasRun = false;

    renderAll();
    updateProperties();
    clearResults();
}

function saveHistory() {
    undoStack.push(cloneState());

    if (undoStack.length > 60) {
        undoStack.shift();
    }

    redoStack = [];
}

function snapGrid(value) {
    return Math.round(value);
}

function setStatus(message) {
    statusText.textContent = message;
}

function getSelectedComponent() {
    return components.find(item => item.id === selectedId);
}

function clearResults() {
    simulationHasRun = false;
    resultsContent.hidden = true;

    resultMessage.hidden = false;
    resultMessage.className = "result-message";
    resultMessage.textContent = "Run the simulation to see results.";

    document.querySelector(".result-indicator").style.background =
        "var(--muted)";
}


/* =========================================
   THEME
========================================= */

const themeSelect = document.getElementById("themeSelect");

function applyTheme(theme) {
    let actualTheme = theme;

    if (theme === "system") {
        actualTheme = window.matchMedia &&
            window.matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light";
    }

    document.body.classList.toggle(
        "dark",
        actualTheme === "dark"
    );

    localStorage.setItem("circuitTheme", theme);
    themeSelect.value = theme;
}

const savedTheme = localStorage.getItem("circuitTheme") || "light";
applyTheme(savedTheme);

themeSelect.addEventListener("change", () => {
    applyTheme(themeSelect.value);
});

if (window.matchMedia) {
    window.matchMedia("(prefers-color-scheme: dark)")
        .addEventListener("change", () => {
            if (themeSelect.value === "system") {
                applyTheme("system");
            }
        });
}


/* =========================================
   COMPONENT LIBRARY
========================================= */

document.querySelectorAll(".library-item").forEach(button => {

    button.addEventListener("click", () => {

        document.querySelectorAll(".library-item")
            .forEach(item => item.classList.remove("active"));

        button.classList.add("active");

        placementType = button.dataset.type;
        activeTool = "select";

        updateToolButtons();

        setStatus(
            "Click on the grid to place " +
            componentInfo[placementType].name + "."
        );
    });

});


/* =========================================
   TOOL SELECTION
========================================= */

document.querySelectorAll(".tool-button[data-tool]")
    .forEach(button => {

        button.addEventListener("click", () => {

            placementType = null;

            document.querySelectorAll(".library-item")
                .forEach(item => item.classList.remove("active"));

            activeTool = button.dataset.tool;

            updateToolButtons();

            if (activeTool === "wire") {
                setStatus("Click a starting grid point, then an ending point.");
            } else {
                setStatus("Select and move components on the grid.");
            }
        });

    });

function updateToolButtons() {
    document.querySelectorAll(".tool-button[data-tool]")
        .forEach(button => {
            button.classList.toggle(
                "active",
                button.dataset.tool === activeTool
            );
        });
}


/* =========================================
   CANVAS COORDINATES
========================================= */

function canvasPoint(event) {
    const rect = circuitCanvas.getBoundingClientRect();

    const px = (event.clientX - rect.left) / zoom;
    const py = (event.clientY - rect.top) / zoom;

    return {
        x: snapGrid(px / CELL),
        y: snapGrid(py / CELL)
    };
}


/* =========================================
   ADD COMPONENT
========================================= */

function addComponent(type, point) {

    saveHistory();

    const info = componentInfo[type];

    const component = {
        id: makeId(),
        type,
        x: point.x,
        y: point.y,
        rotation: 0,
        value: info.defaultValue,
        state: "closed"
    };

    components.push(component);

    selectedId = component.id;
    selectedWireId = null;

    placementType = null;

    document.querySelectorAll(".library-item")
        .forEach(item => item.classList.remove("active"));

    renderAll();
    updateProperties();

    setStatus(info.name + " placed on the grid.");
}


/* =========================================
   COMPONENT TERMINAL POSITIONS
========================================= */

function rotateOffset(offset, degrees) {
    const radians = degrees * Math.PI / 180;

    const x =
        offset.x * Math.cos(radians) -
        offset.y * Math.sin(radians);

    const y =
        offset.x * Math.sin(radians) +
        offset.y * Math.cos(radians);

    return {
        x: Math.round(x),
        y: Math.round(y)
    };
}

function terminalPositions(component) {

    const info = componentInfo[component.type];

    return info.terminals.map(offset => {

        const rotated = rotateOffset(offset, component.rotation);

        return {
            x: component.x + rotated.x,
            y: component.y + rotated.y
        };

    });
}


/* =========================================
   RENDER COMPONENTS
========================================= */

function componentSymbolHTML(component) {

    switch (component.type) {

        case "resistor":
            return `
                <svg class="resistor-svg" viewBox="0 0 100 36">
                    <path d="M0 18 H12 L20 7 L30 29 L40 7
                    L50 29 L60 7 L70 29 L80 7 L88 18 H100"
                    stroke="currentColor"
                    stroke-width="2.5"
                    fill="none"
                    stroke-linejoin="round"/>
                </svg>
            `;

        case "voltage":
            return `
                <div class="source-circle">
                    <span>+</span>
                </div>
            `;

        case "current":
            return `
                <div class="source-circle current">
                    <span>→</span>
                </div>
            `;

        case "ground":
            return `
                <svg class="ground-svg" viewBox="0 0 48 48">
                    <path d="M24 0 V18 M9 18 H39 M14 25 H34 M19 32 H29"
                    stroke="currentColor"
                    stroke-width="2.5"
                    fill="none"/>
                </svg>
            `;

        case "switch":
            return component.state === "closed"
                ? `<div class="switch-symbol">─o─o─</div>`
                : `<div class="switch-symbol">─o/  o─</div>`;

        case "diode":
            return `<div class="diode-symbol">▷|</div>`;

        case "opamp":
            return `
                <svg class="opamp-svg" viewBox="0 0 70 60">
                    <path d="M8 5 L8 55 L62 30 Z"
                    stroke="currentColor"
                    stroke-width="2"
                    fill="none"/>
                    <text x="14" y="22" font-size="12" fill="currentColor">−</text>
                    <text x="14" y="43" font-size="12" fill="currentColor">+</text>
                </svg>
            `;

        default:
            return "";
    }
}

function renderComponents() {

    componentLayer.innerHTML = "";

    components.forEach(component => {

        const element = document.createElement("div");

        element.className = "component";
        element.dataset.id = component.id;

        if (component.id === selectedId) {
            element.classList.add("selected");
        }

        element.style.left = `${component.x * CELL}px`;
        element.style.top = `${component.y * CELL}px`;

        element.style.transform =
            `translate(-50%, -50%) rotate(${component.rotation}deg)`;

        const info = componentInfo[component.type];

        let valueText = "";

        if (component.type === "resistor") {
            valueText = formatValue(component.value) + " Ω";
        }

        if (component.type === "voltage") {
            valueText = formatValue(component.value) + " V";
        }

        if (component.type === "current") {
            valueText = formatValue(component.value) + " A";
        }

        const terminals = info.terminals.map((offset, index) => {

            if (component.type === "ground") {
                return "";
            }

            if (component.type === "opamp") {
                return "";
            }

            return index === 0
                ? `<span class="terminal-dot terminal-left"></span>`
                : `<span class="terminal-dot terminal-right"></span>`;
        }).join("");

        element.innerHTML = `
            <div class="component-symbol">
                ${componentSymbolHTML(component)}
            </div>

            ${terminals}

            <div class="component-value-tag">${valueText}</div>

            <div class="component-name-tag">
                ${info.name}
            </div>
        `;

        /*
           DRAGGING FIX:
           Pointer capture keeps the drag active while moving.
           The component is not recreated until pointerup.
        */

        element.addEventListener("pointerdown", event => {

            event.stopPropagation();

            if (activeTool === "wire") {

                const positions = terminalPositions(component);

                const clickPoint = canvasPoint(event);

                let nearest = positions[0];

                let nearestDistance = Infinity;

                positions.forEach(position => {

                    const distance =
                        Math.hypot(
                            position.x - clickPoint.x,
                            position.y - clickPoint.y
                        );

                    if (distance < nearestDistance) {
                        nearestDistance = distance;
                        nearest = position;
                    }

                });

                startWireAt(nearest);
                return;
            }

            if (placementType || activeTool !== "select") {
                return;
            }

            selectedId = component.id;
            selectedWireId = null;

            componentLayer.querySelectorAll(".component")
                .forEach(el => {
                    el.classList.toggle(
                        "selected",
                        el.dataset.id === selectedId
                    );
                });

            updateProperties();

            componentDragging = {
                id: component.id,
                startX: event.clientX,
                startY: event.clientY,
                originalX: component.x,
                originalY: component.y,
                moved: false,
                originalState: cloneState()
            };

            element.setPointerCapture(event.pointerId);
        });

        element.addEventListener("click", event => {
            event.stopPropagation();

            if (activeTool === "select" && !placementType) {
                selectedId = component.id;
                selectedWireId = null;
                updateProperties();
            }
        });

        componentLayer.appendChild(element);
    });

    emptyMessage.classList.toggle(
        "hidden",
        components.length > 0
    );
}


/* =========================================
   RENDER WIRES
========================================= */

function renderWires() {

    wireLayer.innerHTML = "";

    wires.forEach(wire => {

        const points = wire.points.map(point => {
            return `${point.x * CELL},${point.y * CELL}`;
        }).join(" ");

        const line = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "polyline"
        );

        line.setAttribute("points", points);
        line.setAttribute("class", "wire-line");

        if (wire.id === selectedWireId) {
            line.classList.add("selected");
        }

        line.addEventListener("click", event => {

            event.stopPropagation();

            if (activeTool === "select" && !placementType) {
                selectedWireId = wire.id;
                selectedId = null;

                updateProperties();
                renderWires();
            }

        });

        wireLayer.appendChild(line);
    });

    if (wireDrawing) {

        const start = wireDrawing.start;
        const end = wireDrawing.current || start;

        const middle = {
            x: end.x,
            y: start.y
        };

        const preview = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "polyline"
        );

        preview.setAttribute(
            "points",
            [
                `${start.x * CELL},${start.y * CELL}`,
                `${middle.x * CELL},${middle.y * CELL}`,
                `${end.x * CELL},${end.y * CELL}`
            ].join(" ")
        );

        preview.setAttribute("class", "wire-preview");

        wireLayer.appendChild(preview);
    }
}


/* =========================================
   WIRE DRAWING
========================================= */

function startWireAt(point) {

    if (!wireDrawing) {

        wireDrawing = {
            start: point,
            current: point
        };

        setStatus("Now click the ending point of the wire.");

    } else {

        finishWire(point);

    }

    renderWires();
}

function finishWire(endPoint) {

    if (!wireDrawing) return;

    const start = wireDrawing.start;

    if (start.x === endPoint.x && start.y === endPoint.y) {
        wireDrawing = null;
        renderWires();
        return;
    }

    saveHistory();

    const middle = {
        x: endPoint.x,
        y: start.y
    };

    const points = [start];

    if (middle.x !== start.x || middle.y !== start.y) {
        points.push(middle);
    }

    if (endPoint.x !== middle.x || endPoint.y !== middle.y) {
        points.push(endPoint);
    }

    wires.push({
        id: makeId(),
        points
    });

    wireDrawing = null;

    renderWires();

    setStatus("Wire added.");
}


/* =========================================
   CANVAS CLICK
========================================= */

circuitCanvas.addEventListener("click", event => {

    if (event.target.closest(".component")) return;

    const point = canvasPoint(event);

    if (placementType) {
        addComponent(placementType, point);
        return;
    }

    if (activeTool === "wire") {
        startWireAt(point);
        return;
    }

    selectedId = null;
    selectedWireId = null;

    updateProperties();
    renderComponents();
    renderWires();
});


/* =========================================
   COMPONENT DRAGGING
========================================= */

window.addEventListener("pointermove", event => {

    if (wireDrawing) {
        wireDrawing.current = canvasPoint(event);
        renderWires();
    }

    if (!componentDragging) return;

    const dx =
        (event.clientX - componentDragging.startX) / zoom / CELL;

    const dy =
        (event.clientY - componentDragging.startY) / zoom / CELL;

    if (Math.abs(dx) + Math.abs(dy) > 0.15) {
        componentDragging.moved = true;
    }

    const component = components.find(
        item => item.id === componentDragging.id
    );

    if (!component) return;

    component.x = snapGrid(
        componentDragging.originalX + dx
    );

    component.y = snapGrid(
        componentDragging.originalY + dy
    );

    const element = componentLayer.querySelector(
        `[data-id="${component.id}"]`
    );

    if (element) {
        element.style.left = `${component.x * CELL}px`;
        element.style.top = `${component.y * CELL}px`;
    }
});


window.addEventListener("pointerup", () => {

    if (componentDragging) {

        if (componentDragging.moved) {

            undoStack.push(componentDragging.originalState);

            if (undoStack.length > 60) {
                undoStack.shift();
            }

            redoStack = [];

            setStatus("Component moved successfully.");

            simulationHasRun = false;
        }

        componentDragging = null;

        renderAll();
        updateProperties();
    }

});


/* =========================================
   RENDER ALL
========================================= */

function renderAll() {
    renderWires();
    renderComponents();
}


/* =========================================
   PROPERTIES PANEL
========================================= */

function updateProperties() {

    const component = getSelectedComponent();

    if (!component) {

        noSelection.hidden = false;
        propertiesContent.hidden = true;

        return;
    }

    noSelection.hidden = true;
    propertiesContent.hidden = false;

    const info = componentInfo[component.type];

    propertyName.textContent = info.name;
    rotationValue.textContent = component.rotation + "°";

    const hasValue =
        ["resistor", "voltage", "current"].includes(component.type);

    valueSection.hidden = !hasValue;
    switchSection.hidden = component.type !== "switch";

    if (hasValue) {
        componentValue.value = component.value;
        valueUnit.textContent = info.unit;
    }

    if (component.type === "switch") {
        switchState.value = component.state;
    }
}


/* =========================================
   APPLY PROPERTY CHANGES
========================================= */

document.getElementById("applyBtn")
    .addEventListener("click", () => {

        const component = getSelectedComponent();

        if (!component) return;

        if (["resistor", "voltage", "current"].includes(component.type)) {

            const value = Number(componentValue.value);

            if (!Number.isFinite(value) || value < 0) {
                alert("Please enter a valid non-negative value.");
                return;
            }

            if (component.type === "resistor" && value === 0) {
                alert("Resistance must be greater than zero.");
                return;
            }

            saveHistory();

            component.value = value;
        }

        if (component.type === "switch") {

            saveHistory();

            component.state = switchState.value;
        }

        simulationHasRun = false;

        renderComponents();
        updateProperties();
        clearResults();

        setStatus("Component properties updated.");
    });


/* =========================================
   ROTATE COMPONENT
========================================= */

document.getElementById("rotateBtn")
    .addEventListener("click", () => {

        const component = getSelectedComponent();

        if (!component) {
            setStatus("Select a component first.");
            return;
        }

        saveHistory();

        component.rotation =
            (component.rotation + 90) % 360;

        renderComponents();
        updateProperties();

        setStatus("Component rotated.");
    });


/* =========================================
   DELETE COMPONENT OR WIRE
========================================= */

function deleteSelected() {

    if (selectedId) {

        saveHistory();

        components = components.filter(
            item => item.id !== selectedId
        );

        selectedId = null;

        renderAll();
        updateProperties();
        clearResults();

        setStatus("Component deleted.");
        return;
    }

    if (selectedWireId) {

        saveHistory();

        wires = wires.filter(
            item => item.id !== selectedWireId
        );

        selectedWireId = null;

        renderAll();
        updateProperties();
        clearResults();

        setStatus("Wire deleted.");
        return;
    }

    setStatus("Select a component or wire to delete.");
}

document.getElementById("deleteBtn")
    .addEventListener("click", deleteSelected);

document.getElementById("propertyDeleteBtn")
    .addEventListener("click", deleteSelected);


/* =========================================
   UNDO AND REDO
========================================= */

document.getElementById("undoBtn")
    .addEventListener("click", () => {

        if (undoStack.length === 0) {
            setStatus("Nothing to undo.");
            return;
        }

        redoStack.push(cloneState());

        const previous = undoStack.pop();

        restoreState(previous);

        setStatus("Undo successful.");
    });


document.getElementById("redoBtn")
    .addEventListener("click", () => {

        if (redoStack.length === 0) {
            setStatus("Nothing to redo.");
            return;
        }

        undoStack.push(cloneState());

        const next = redoStack.pop();

        restoreState(next);

        setStatus("Redo successful.");
    });


/* =========================================
   ZOOM
========================================= */

function updateZoom() {

    circuitCanvas.style.transform = `scale(${zoom})`;

    document.getElementById("zoomLabel").textContent =
        Math.round(zoom * 100) + "%";
}

document.getElementById("zoomInBtn")
    .addEventListener("click", () => {

        zoom = Math.min(2, zoom + 0.1);
        updateZoom();
    });

document.getElementById("zoomOutBtn")
    .addEventListener("click", () => {

        zoom = Math.max(0.5, zoom - 0.1);
        updateZoom();
    });


/* =========================================
   GRID TOGGLE
========================================= */

document.getElementById("gridBtn")
    .addEventListener("click", event => {

        gridVisible = !gridVisible;

        circuitCanvas.classList.toggle(
            "no-grid",
            !gridVisible
        );

        event.target.textContent =
            gridVisible ? "Grid: ON" : "Grid: OFF";
    });


/* =========================================
   SAVE AND LOAD CIRCUIT
========================================= */

document.getElementById("saveBtn")
    .addEventListener("click", () => {

        const data = {
            project: "DC Circuit Studio",
            version: "1.0",
            components,
            wires
        };

        const blob = new Blob(
            [JSON.stringify(data, null, 2)],
            { type: "application/json" }
        );

        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = url;
        link.download = "my-circuit.json";
        link.click();

        URL.revokeObjectURL(url);

        setStatus("Circuit saved.");
    });


document.getElementById("loadBtn")
    .addEventListener("click", () => {

        document.getElementById("loadInput").click();

    });


document.getElementById("loadInput")
    .addEventListener("change", event => {

        const file = event.target.files[0];

        if (!file) return;

        const reader = new FileReader();

        reader.onload = () => {

            try {

                const data = JSON.parse(reader.result);

                if (
                    !Array.isArray(data.components) ||
                    !Array.isArray(data.wires)
                ) {
                    throw new Error("Invalid circuit file.");
                }

                saveHistory();

                components = data.components;
                wires = data.wires;

                selectedId = null;
                selectedWireId = null;

                renderAll();
                updateProperties();
                clearResults();

                setStatus("Circuit loaded successfully.");

            } catch (error) {

                alert("Could not load this circuit file.");

            }

            event.target.value = "";
        };

        reader.readAsText(file);
    });


/* =========================================
   NUMBER FORMATTING
========================================= */

function formatValue(value) {

    if (!Number.isFinite(value)) return "—";

    if (value === 0) return "0";

    return Number(value.toPrecision(5)).toString();
}


/* =========================================
   UNION-FIND FOR CIRCUIT NODES
========================================= */

class DisjointSet {

    constructor() {
        this.parent = new Map();
    }

    add(key) {
        if (!this.parent.has(key)) {
            this.parent.set(key, key);
        }
    }

    find(key) {

        this.add(key);

        const parent = this.parent.get(key);

        if (parent !== key) {
            this.parent.set(key, this.find(parent));
        }

        return this.parent.get(key);
    }

    union(a, b) {

        const rootA = this.find(a);
        const rootB = this.find(b);

        if (rootA !== rootB) {
            this.parent.set(rootB, rootA);
        }
    }
}

function pointKey(point) {
    return `${point.x},${point.y}`;
}


/* =========================================
   ADD GRID POINTS ALONG WIRES
========================================= */

function pointsAlongSegment(start, end) {

    const points = [];

    const dx = Math.sign(end.x - start.x);
    const dy = Math.sign(end.y - start.y);

    let x = start.x;
    let y = start.y;

    points.push({ x, y });

    while (x !== end.x || y !== end.y) {

        x += dx;
        y += dy;

        points.push({ x, y });

    }

    return points;
}


/* =========================================
   BUILD CIRCUIT NODES
========================================= */

function buildCircuitNodes() {

    const ds = new DisjointSet();

    const terminalMap = new Map();

    // Add all component terminals.
    components.forEach(component => {

        const terminals = terminalPositions(component);

        terminalMap.set(component.id, terminals);

        terminals.forEach(point => {
            ds.add(pointKey(point));
        });

    });

    // Join every grid point along each wire.
    wires.forEach(wire => {

        for (let i = 0; i < wire.points.length - 1; i++) {

            const segmentPoints = pointsAlongSegment(
                wire.points[i],
                wire.points[i + 1]
            );

            for (let j = 0; j < segmentPoints.length; j++) {

                ds.add(pointKey(segmentPoints[j]));

                if (j > 0) {

                    ds.union(
                        pointKey(segmentPoints[j - 1]),
                        pointKey(segmentPoints[j])
                    );

                }
            }
        }
    });

    // All ground symbols share the same reference node.
    const groundKeys = [];

    components.forEach(component => {

        if (component.type === "ground") {

            const point = terminalMap.get(component.id)[0];

            groundKeys.push(pointKey(point));
        }

    });

    if (groundKeys.length === 0) {
        throw new Error("Place a ground component before running the simulation.");
    }

    for (let i = 1; i < groundKeys.length; i++) {
        ds.union(groundKeys[0], groundKeys[i]);
    }

    // Make sure wire crossings and terminals are connected.
    const rootSet = new Set();

    ds.parent.forEach((value, key) => {
        rootSet.add(ds.find(key));
    });

    const groundRoot = ds.find(groundKeys[0]);

    const roots = [...rootSet].filter(
        root => root !== groundRoot
    );

    const nodeIndex = new Map();

    roots.forEach((root, index) => {
        nodeIndex.set(root, index);
    });

    function getNode(point) {
        const root = ds.find(pointKey(point));

        if (root === groundRoot) {
            return -1;
        }

        return nodeIndex.get(root);
    }

    return {
        terminalMap,
        getNode,
        nodeCount: roots.length,
        groundRoot
    };
}


/* =========================================
   LINEAR EQUATION SOLVER
   Gaussian Elimination
========================================= */

function solveLinear(matrix, vector) {

    const n = vector.length;

    const A = matrix.map((row, i) => [
        ...row,
        vector[i]
    ]);

    for (let i = 0; i < n; i++) {

        let maxRow = i;

        for (let k = i + 1; k < n; k++) {

            if (
                Math.abs(A[k][i]) >
                Math.abs(A[maxRow][i])
            ) {
                maxRow = k;
            }

        }

        [A[i], A[maxRow]] = [A[maxRow], A[i]];

        const pivot = A[i][i];

        if (Math.abs(pivot) < 1e-12) {
            throw new Error(
                "Circuit cannot be solved. Check for floating nodes, missing connections, or conflicting voltage sources."
            );
        }

        for (let j = i; j <= n; j++) {
            A[i][j] /= pivot;
        }

        for (let k = 0; k < n; k++) {

            if (k === i) continue;

            const factor = A[k][i];

            for (let j = i; j <= n; j++) {
                A[k][j] -= factor * A[i][j];
            }
        }
    }

    return A.map(row => row[n]);
}


/* =========================================
   NODE VOLTAGE HELPER
========================================= */

function voltageAt(node, solution) {

    if (node === -1) {
        return 0;
    }

    return solution[node];
}


/* =========================================
   CIRCUIT ANALYSIS - MNA
========================================= */

function runAnalysis() {

    if (components.length === 0) {
        throw new Error("Place components on the grid first.");
    }

    const supported = components.filter(component =>
        ["resistor", "voltage", "current", "ground", "switch"].includes(component.type)
    );

    if (!supported.some(component => component.type === "ground")) {
        throw new Error("A ground component is required.");
    }

    const network = buildCircuitNodes();

    const nodeCount = network.nodeCount;

    const voltageSources = supported.filter(
        component => component.type === "voltage"
         );

    const matrixSize = nodeCount + voltageSources.length;

    if (matrixSize === 0) {
        throw new Error("The circuit has no solvable nodes.");
    }

    const matrix = Array.from(
        { length: matrixSize },
        () => Array(matrixSize).fill(0)
    );

    const rhs = Array(matrixSize).fill(0);

    const componentNodes = new Map();

    supported.forEach(component => {

        const terminals = network.terminalMap.get(component.id);

        componentNodes.set(
            component.id,
            terminals.map(point => network.getNode(point))
        );

    });

    // Resistor and closed switch conductance stamping.
    supported.forEach(component => {

        if (
            component.type !== "resistor" &&
            component.type !== "switch"
        ) {
            return;
        }

        if (
            component.type === "switch" &&
            component.state === "open"
        ) {
            return;
        }

        const [a, b] = componentNodes.get(component.id);

        const resistance =
            component.type === "switch"
                ? 0.000001
                : component.value;

        if (!Number.isFinite(resistance) || resistance <= 0) {
            throw new Error("A resistor must have a resistance greater than zero.");
        }

        const conductance = 1 / resistance;

        if (a !== -1) {
            matrix[a][a] += conductance;
        }

        if (b !== -1) {
            matrix[b][b] += conductance;
        }

        if (a !== -1 && b !== -1) {
            matrix[a][b] -= conductance;
            matrix[b][a] -= conductance;
        }

    });

    // Current source stamping.
    supported.forEach(component => {

        if (component.type !== "current") return;

        const [a, b] = componentNodes.get(component.id);

        const current = component.value;

        if (!Number.isFinite(current)) {
            throw new Error("Invalid current source value.");
        }

        // Positive current flows from terminal 1 to terminal 2.
        if (a !== -1) rhs[a] -= current;
        if (b !== -1) rhs[b] += current;

    });

    // Voltage source MNA stamping.
    voltageSources.forEach((component, index) => {

        const [a, b] = componentNodes.get(component.id);

        const sourceRow = nodeCount + index;

        if (a !== -1) {
            matrix[a][sourceRow] += 1;
            matrix[sourceRow][a] += 1;
        }

        if (b !== -1) {
            matrix[b][sourceRow] -= 1;
            matrix[sourceRow][b] -= 1;
        }

        rhs[sourceRow] = component.value;

    });

    const solution = solveLinear(matrix, rhs);

    const nodeNames = new Map();

    for (let i = 0; i < nodeCount; i++) {
        nodeNames.set(i, `Node ${i + 1}`);
    }

    const nodeData = [];

    for (let i = 0; i < nodeCount; i++) {

        nodeData.push({
            name: `Node ${i + 1}`,
            voltage: solution[i]
        });

    }

    nodeData.push({
        name: "Ground",
        voltage: 0
    });

    const currentData = [];
    const powerData = [];

    supported.forEach(component => {

        if (component.type === "ground") return;

        const [a, b] = componentNodes.get(component.id);

        const va = voltageAt(a, solution);
        const vb = voltageAt(b, solution);

        let current = 0;
        let power = 0;

        if (component.type === "resistor") {

            current = (va - vb) / component.value;
            power = current * current * component.value;

        }

        if (component.type === "switch") {

            if (component.state === "closed") {
                current = (va - vb) / 0.000001;
            }

            power = (va - vb) * current;
        }

        if (component.type === "current") {

            current = component.value;
            power = (va - vb) * current;

        }

        if (component.type === "voltage") {

            const sourceIndex = voltageSources.findIndex(
                item => item.id === component.id
            );

            current = solution[nodeCount + sourceIndex];
            power = (va - vb) * current;

        }

        currentData.push({
            name: componentInfo[component.type].name,
            id: component.id,
            current
        });

        powerData.push({
            name: componentInfo[component.type].name,
            id: component.id,
            power
        });

    });

    return {
        nodeData,
        currentData,
        powerData
    };
}


/* =========================================
   DISPLAY SIMULATION RESULTS
========================================= */

function addResultRow(container, label, value) {

    const row = document.createElement("div");

    row.className = "result-row";

    const left = document.createElement("span");
    left.textContent = label;

    const right = document.createElement("span");
    right.textContent = value;

    row.appendChild(left);
    row.appendChild(right);

    container.appendChild(row);
}

function showResults(results) {

    nodeResults.innerHTML = "";
    currentResults.innerHTML = "";
    powerResults.innerHTML = "";

    results.nodeData.forEach(item => {

        addResultRow(
            nodeResults,
            item.name,
            formatValue(item.voltage) + " V"
        );

    });

    results.currentData.forEach(item => {

        addResultRow(
            currentResults,
            item.name,
            formatValue(item.current) + " A"
        );

    });

    results.powerData.forEach(item => {

        addResultRow(
            powerResults,
            item.name,
            formatValue(item.power) + " W"
        );

    });

    resultsContent.hidden = false;

    resultMessage.hidden = false;
    resultMessage.className = "result-message success";
    resultMessage.textContent = "Simulation completed successfully.";

    document.querySelector(".result-indicator").style.background =
        "var(--success)";

    simulationHasRun = true;
}


/* =========================================
   RUN BUTTON
========================================= */

document.getElementById("runBtn")
    .addEventListener("click", () => {

        try {

            const results = runAnalysis();

            showResults(results);

            setStatus("Simulation completed successfully.");

        } catch (error) {

            resultsContent.hidden = true;

            resultMessage.hidden = false;
            resultMessage.className = "result-message error";
            resultMessage.textContent = error.message;

            document.querySelector(".result-indicator").style.background =
                "var(--danger)";

            setStatus("Simulation could not be completed.");

        }

    });


/* =========================================
   KEYBOARD SHORTCUTS
========================================= */

document.addEventListener("keydown", event => {

    const tag = event.target.tagName;

    if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT"
    ) {
        return;
    }

    if (event.key === "Delete" || event.key === "Backspace") {
        deleteSelected();
    }

    if (event.key.toLowerCase() === "r") {
        document.getElementById("rotateBtn").click();
    }

    if (event.key === "Escape") {

        placementType = null;
        wireDrawing = null;

        document.querySelectorAll(".library-item")
            .forEach(item => item.classList.remove("active"));

        activeTool = "select";

        updateToolButtons();
        renderWires();

        setStatus("Selection cancelled.");
    }

});


/* =========================================
   INITIALIZATION
========================================= */

renderAll();
updateProperties();
updateZoom();
clearResults();

setStatus("Ready. Select a component to begin.");