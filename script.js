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
let wireDragJustFinished = false;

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
        unit: "mA",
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
        name: "Diode",
        unit: "",
        defaultValue: 0,
        terminals: [
            { x: -2, y: 0 },
            { x: 2, y: 0 }
        ]
    },

    voltmeter: {
        name: "Voltmeter",
        unit: "",
        defaultValue: 0,
        terminals: [
            { x: -2, y: 0 },
            { x: 2, y: 0 }
        ]
    },

    ammeter: {
        name: "Ammeter",
        unit: "",
        defaultValue: 0,
        terminals: [
            { x: -2, y: 0 },
            { x: 2, y: 0 }
        ]
    },

    opamp: {
        name: "Operational Amplifier",
        unit: "",
        defaultValue: 0,
        // Pin coordinates match the 80x80 SVG: IN− (-2,-1), IN+ (-2,+1), OUT (+2,0).
        terminals: [
            { x: -2, y: -1 },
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
        state: "closed",
        ...(type === "opamp" ? { supplyPositive: 12, supplyNegative: -12 } : {})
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


/*
   Keep wire endpoints attached to component terminals when a component
   moves or rotates. Wires are stored as grid points, so after an endpoint
   moves we rebuild its orthogonal route.
*/
function routeWirePoints(start, end) {

    const points = [{ x: start.x, y: start.y }];
    const corner = { x: end.x, y: start.y };

    if (corner.x !== start.x || corner.y !== start.y) {
        points.push(corner);
    }

    if (end.x !== corner.x || end.y !== corner.y) {
        points.push({ x: end.x, y: end.y });
    }

    return points;
}

function updateWiresForTerminalChange(oldTerminals, newTerminals) {

    const movedTerminals = new Map();

    oldTerminals.forEach((oldPoint, index) => {
        const newPoint = newTerminals[index];
        if (
            newPoint &&
            (oldPoint.x !== newPoint.x || oldPoint.y !== newPoint.y)
        ) {
            movedTerminals.set(pointKey(oldPoint), newPoint);
        }
    });

    if (movedTerminals.size === 0) return;

    wires.forEach(wire => {

        if (!Array.isArray(wire.points) || wire.points.length < 2) return;

        let changed = false;
        const start = wire.points[0];
        const end = wire.points[wire.points.length - 1];

        const newStart = movedTerminals.get(pointKey(start));
        const newEnd = movedTerminals.get(pointKey(end));

        if (newStart) {
            wire.points[0] = { x: newStart.x, y: newStart.y };
            changed = true;
        }

        if (newEnd) {
            wire.points[wire.points.length - 1] = {
                x: newEnd.x,
                y: newEnd.y
            };
            changed = true;
        }

        if (changed) {
            const first = wire.points[0];
            const last = wire.points[wire.points.length - 1];
            wire.points = routeWirePoints(first, last);
        }
    });
}

function nearestComponentTerminal(point, maxDistance = Infinity) {

    let nearest = null;
    let nearestDistance = maxDistance;

    components.forEach(component => {
        terminalPositions(component).forEach(terminal => {
            const distance = Math.hypot(
                terminal.x - point.x,
                terminal.y - point.y
            );

            if (distance <= nearestDistance) {
                nearestDistance = distance;
                nearest = terminal;
            }
        });
    });

    return nearest
        ? { x: nearest.x, y: nearest.y }
        : { x: point.x, y: point.y };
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
                <svg class="source-svg" viewBox="0 0 100 64" aria-label="DC voltage source">
                    <path d="M10 32 H29 M71 32 H90" stroke="currentColor" stroke-width="2.5" fill="none"/>
                    <circle cx="50" cy="32" r="21" stroke="currentColor" stroke-width="2.5" style="fill:var(--panel)"/>
                    <text class="pol-plus" x="38" y="39" text-anchor="middle" font-size="22">+</text>
                    <text class="pol-minus" x="62" y="39" text-anchor="middle" font-size="22">−</text>
                    <text class="pol-plus" x="13" y="22" text-anchor="middle" font-size="16">+</text>
                    <text class="pol-minus" x="87" y="22" text-anchor="middle" font-size="16">−</text>
                </svg>
            `;

        case "current":
            return `
                <svg class="source-svg" viewBox="0 0 100 64" aria-label="DC current source">
                    <path d="M10 32 H29 M71 32 H90" stroke="currentColor" stroke-width="2.5" fill="none"/>
                    <circle cx="50" cy="32" r="21" stroke="currentColor" stroke-width="2.5" style="fill:var(--panel)"/>
                    <path d="M36 32 H63 M55 24 L63 32 L55 40" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
                </svg>
            `;

        case "voltmeter":
        case "ammeter":
            return `
                <svg class="source-svg" viewBox="0 0 100 64" aria-label="${component.type}">
                    <path d="M10 32 H29 M71 32 H90" stroke="currentColor" stroke-width="2.5" fill="none"/>
                    <circle cx="50" cy="32" r="21" stroke="currentColor" stroke-width="2.5" style="fill:var(--panel)"/>
                    <text x="50" y="40" text-anchor="middle" font-size="22" font-weight="bold" fill="currentColor"
                          transform="rotate(${-component.rotation} 50 32)">${component.type === "voltmeter" ? "V" : "A"}</text>
                    <text class="pol-plus" x="13" y="22" text-anchor="middle" font-size="16">+</text>
                    <text class="pol-minus" x="87" y="22" text-anchor="middle" font-size="16">−</text>
                </svg>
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
            return `
                <svg class="diode-svg" viewBox="0 0 100 36" aria-label="Diode">
                    <path d="M0 18 H35 M65 18 H100" stroke="currentColor" stroke-width="2.5" fill="none"/>
                    <path d="M35 5 L35 31 L65 18 Z" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linejoin="round"/>
                    <path d="M65 4 V32" stroke="currentColor" stroke-width="3" fill="none"/>
                </svg>
            `;

        case "opamp":
            return `
                <svg class="opamp-svg" viewBox="0 0 80 80" aria-label="Operational amplifier">
                    <path d="M20 5 L20 75 L70 40 Z" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linejoin="round"/>
                    <path d="M0 20 H20 M0 60 H20 M70 40 H80" stroke="currentColor" stroke-width="2.2" fill="none"/>
                    <text x="25" y="24" font-size="13" font-weight="bold" fill="currentColor">−</text>
                    <text x="25" y="64" font-size="13" font-weight="bold" fill="currentColor">+</text>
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
        element.dataset.type = component.type;

        if (component.id === selectedId) {
            element.classList.add("selected");
        }

        element.style.left = `${component.x * CELL}px`;
        element.style.top = `${component.y * CELL}px`;

        // Keep labels upright; rotate only the electrical symbol and its terminals.
        element.style.transform = 'translate(-50%, -50%)';

        const info = componentInfo[component.type];

        let valueText = "";

        if (component.type === "resistor") {
            valueText = formatValue(component.value) + " Ω";
        }

        if (component.type === "voltage") {
            valueText = formatValue(component.value) + " V";
        }

        if (component.type === "current") {
            valueText = formatValue(component.value * 1000) + " mA";
        }

        const terminals = info.terminals.map((offset, index) => {

            if (component.type === "ground") {
                return "";
            }
            if (component.type === "opamp") {
                const pinClass = ["terminal-opamp-minus", "terminal-opamp-plus", "terminal-opamp-out"][index];
                return `<span class="terminal-dot ${pinClass}"></span>`;
            }

            const side = index === 0 ? "terminal-left" : "terminal-right";
            let polarity = "";

            if (["voltage", "voltmeter", "ammeter"].includes(component.type)) {
                polarity = index === 0 ? " terminal-pos" : " terminal-neg";
            }

            return `<span class="terminal-dot ${side}${polarity}"></span>`;
        }).join("");

        element.innerHTML = `
            <div class="component-rotatable" style="transform: rotate(${component.rotation}deg)">
                <div class="component-symbol">
                    ${componentSymbolHTML(component)}
                </div>
                ${terminals}
            </div>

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

            // Wire drawing is handled once by the canvas pointerdown
            // capture listener. Do not start a second wire here.
            if (activeTool === "wire") {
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

    const points = routeWirePoints(start, endPoint);

    wires.push({
        id: makeId(),
        points
    });

    wireDrawing = null;

    renderWires();

    setStatus("Wire added.");
}


/* =========================================
   DRAG-TO-DRAW WIRES
   Start on the canvas or near a component terminal,
   then drag to the destination and release.
========================================= */

circuitCanvas.addEventListener("pointerdown", event => {

    if (activeTool !== "wire" || placementType) return;

    const componentElement = event.target.closest(".component");
    let startPoint = canvasPoint(event);

    // If the drag begins on a component, anchor it to its nearest terminal.
    if (componentElement) {
        const component = components.find(
            item => item.id === componentElement.dataset.id
        );

        if (component) {
            const terminals = terminalPositions(component);
            let nearest = terminals[0];
            let nearestDistance = Infinity;

            terminals.forEach(point => {
                const distance = Math.hypot(
                    point.x - startPoint.x,
                    point.y - startPoint.y
                );
                if (distance < nearestDistance) {
                    nearestDistance = distance;
                    nearest = point;
                }
            });

            startPoint = { x: nearest.x, y: nearest.y };
        }
    }

    event.preventDefault();
    event.stopPropagation();

    wireDrawing = {
        start: startPoint,
        current: startPoint,
        pointerId: event.pointerId,
        moved: false
    };

    circuitCanvas.setPointerCapture(event.pointerId);
    setStatus("Drag to the destination and release to place the wire.");
    renderWires();

}, true);

/* =========================================
   CANVAS CLICK
========================================= */

circuitCanvas.addEventListener("click", event => {

    // A wire is now created by dragging, not by two separate clicks.
    if (wireDragJustFinished) {
        wireDragJustFinished = false;
        event.preventDefault();
        return;
    }

    if (event.target.closest(".component")) return;

    const point = canvasPoint(event);

    if (placementType) {
        addComponent(placementType, point);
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

    if (wireDrawing && event.pointerId === wireDrawing.pointerId) {
        const rawPoint = canvasPoint(event);
        const nextPoint = nearestComponentTerminal(rawPoint, 1);

        if (
            nextPoint.x !== wireDrawing.start.x ||
            nextPoint.y !== wireDrawing.start.y
        ) {
            wireDrawing.moved = true;
        }

        wireDrawing.current = nextPoint;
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

    const oldTerminals = terminalPositions(component);

    component.x = snapGrid(
        componentDragging.originalX + dx
    );

    component.y = snapGrid(
        componentDragging.originalY + dy
    );

    const newTerminals = terminalPositions(component);
    updateWiresForTerminalChange(oldTerminals, newTerminals);

    const element = componentLayer.querySelector(
        `[data-id="${component.id}"]`
    );

    if (element) {
        element.style.left = `${component.x * CELL}px`;
        element.style.top = `${component.y * CELL}px`;
    }

    renderWires();
});


window.addEventListener("pointerup", event => {

    if (wireDrawing && event.pointerId === wireDrawing.pointerId) {
        const drawing = wireDrawing;
        const endPoint = nearestComponentTerminal(canvasPoint(event), 1);
        wireDrawing = null;

        if (drawing.moved && (
            drawing.start.x !== endPoint.x ||
            drawing.start.y !== endPoint.y
        )) {
            // Reuse the existing orthogonal wire routing and history support.
            wireDrawing = { start: drawing.start, current: endPoint };
            finishWire(endPoint);
            wireDragJustFinished = true;
            simulationHasRun = false;
        } else {
            renderWires();
            setStatus("Wire cancelled. Drag from a start point to a destination.");
            wireDragJustFinished = true;
        }
    }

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

        const moved = componentDragging.moved;
        componentDragging = null;

        if (moved) renderAll();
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

    let railSection = document.getElementById("opampRailSection");
    if (!railSection) {
        railSection = document.createElement("div");
        railSection.id = "opampRailSection";
        railSection.className = "opamp-rail-section";
        railSection.innerHTML = `
            <label for="opampPositiveRail">Positive supply (+V)</label>
            <div class="opamp-rail-input"><input id="opampPositiveRail" type="number" min="0.1" step="0.1"><span>V</span></div>
            <label for="opampNegativeRail">Negative supply (−V)</label>
            <div class="opamp-rail-input"><input id="opampNegativeRail" type="number" max="-0.1" step="0.1"><span>V</span></div>
            <small>Output is limited to these supply rails.</small>`;
        valueSection.insertAdjacentElement("afterend", railSection);
    }
    railSection.hidden = component.type !== "opamp";
    if (component.type === "opamp") {
        document.getElementById("opampPositiveRail").value = component.supplyPositive ?? 12;
        document.getElementById("opampNegativeRail").value = component.supplyNegative ?? -12;
    }

    if (hasValue) {
        componentValue.value = component.type === "current"
            ? Number((component.value * 1000).toPrecision(10))
            : component.value;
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

            const value = Number(componentValue.value) /
                (component.type === "current" ? 1000 : 1);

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

        if (component.type === "opamp") {
            const positive = Number(document.getElementById("opampPositiveRail").value);
            const negative = Number(document.getElementById("opampNegativeRail").value);
            if (!Number.isFinite(positive) || !Number.isFinite(negative) || positive <= 0 || negative >= 0) {
                alert("Enter a positive +V rail and a negative −V rail (for example +12 and −12).");
                return;
            }
            if (positive <= negative) {
                alert("The positive supply must be greater than the negative supply.");
                return;
            }
            saveHistory();
            component.supplyPositive = positive;
            component.supplyNegative = negative;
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

        const oldTerminals = terminalPositions(component);

        // CircuitLab-style quarter-turn rotation. The source polarity marks
        // rotate with the symbol, and attached wire endpoints follow the terminals.
        component.rotation = (component.rotation + 90) % 360;

        const newTerminals = terminalPositions(component);
        updateWiresForTerminalChange(oldTerminals, newTerminals);

        renderAll();
        updateProperties();

        setStatus("Component rotated.");
    });


/* =========================================
   DELETE COMPONENT OR WIRE
========================================= */

function deleteSelected() {

    if (selectedId) {

        saveHistory();

        // Remove wires whose endpoints are attached to the deleted component.
        // This prevents orphaned wires from remaining on the canvas.
        const component = components.find(item => item.id === selectedId);
        if (component) {
            const terminalKeys = new Set(
                terminalPositions(component).map(pointKey)
            );
            wires = wires.filter(wire => {
                if (!Array.isArray(wire.points) || wire.points.length < 2) return true;
                const first = wire.points[0];
                const last = wire.points[wire.points.length - 1];
                return !terminalKeys.has(pointKey(first)) && !terminalKeys.has(pointKey(last));
            });
        }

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

function undoAction() {

    if (undoStack.length === 0) {
        setStatus("Nothing to undo.");
        return;
    }

    redoStack.push(cloneState());
    const previous = undoStack.pop();

    restoreState(previous);
    setStatus("Undo successful.");
}

function redoAction() {

    if (redoStack.length === 0) {
        setStatus("Nothing to redo.");
        return;
    }

    undoStack.push(cloneState());
    const next = redoStack.pop();

    restoreState(next);
    setStatus("Redo successful.");
}

document.getElementById("undoBtn")
    .addEventListener("click", undoAction);

document.getElementById("redoBtn")
    .addEventListener("click", redoAction);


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
            version: "1.2",
            savedAt: new Date().toISOString(),
            components,
            wires,
            // Preserve the last successful answer with the saved circuit.
            // The simulation is restored as a result snapshot, not as a running animation.
            results: (typeof P4 !== "undefined" && P4.last)
                ? JSON.parse(JSON.stringify(P4.last))
                : null
        };

        const blob = new Blob(
            [JSON.stringify(data, null, 2)],
            { type: "application/json" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "my-circuit.json";
        document.body.appendChild(link);
        link.click();
        link.remove();

        // Give the browser time to begin the download before releasing the URL.
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);

        setStatus("Circuit saved as my-circuit.json.");
    });


document.getElementById("loadBtn")
    .addEventListener("click", () => {

        document.getElementById("loadInput").click();

    });


function validateCircuitFile(data) {

    if (
        !data ||
        !Array.isArray(data.components) ||
        !Array.isArray(data.wires)
    ) {
        throw new Error("Invalid circuit file: components or wires are missing.");
    }

    const allowedTypes = new Set(Object.keys(componentInfo));

    const importedComponents = data.components.map((item, index) => {

        if (
            !item ||
            !allowedTypes.has(item.type) ||
            !Number.isFinite(Number(item.x)) ||
            !Number.isFinite(Number(item.y))
        ) {
            throw new Error(`Invalid component at position ${index + 1}.`);
        }

        const info = componentInfo[item.type];
        const rotation = Number(item.rotation ?? 0);

        if (!Number.isFinite(rotation)) {
            throw new Error(`Invalid rotation for component ${index + 1}.`);
        }

        let value = Number(item.value ?? info.defaultValue);

        if (
            ["resistor", "voltage", "current"].includes(item.type) &&
            (!Number.isFinite(value) || value < 0 ||
             (item.type === "resistor" && value === 0))
        ) {
            throw new Error(`Invalid value for component ${index + 1}.`);
        }

        return {
            id: String(item.id || makeId()),
            type: item.type,
            x: snapGrid(Number(item.x)),
            y: snapGrid(Number(item.y)),
            rotation: ((Math.round(rotation / 90) * 90) % 360 + 360) % 360,
            value,
            state: item.state === "open" ? "open" : "closed",
            ...(item.type === "opamp" ? {
                supplyPositive: Number.isFinite(Number(item.supplyPositive)) && Number(item.supplyPositive) > 0 ? Number(item.supplyPositive) : 12,
                supplyNegative: Number.isFinite(Number(item.supplyNegative)) && Number(item.supplyNegative) < 0 ? Number(item.supplyNegative) : -12
            } : {})
        };
    });

    const importedWires = data.wires.map((wire, index) => {

        if (
            !wire ||
            !Array.isArray(wire.points) ||
            wire.points.length < 2 ||
            wire.points.some(point =>
                !point ||
                !Number.isFinite(Number(point.x)) ||
                !Number.isFinite(Number(point.y))
            )
        ) {
            throw new Error(`Invalid wire at position ${index + 1}.`);
        }

        const points = wire.points.map(point => ({
            x: snapGrid(Number(point.x)),
            y: snapGrid(Number(point.y))
        }));

        return {
            id: String(wire.id || makeId()),
            points: routeWirePoints(points[0], points[points.length - 1])
        };
    });

    let savedResults = null;
    if (data.results && typeof data.results === "object") {
        const requiredArrays = ["nodeData", "currentData", "powerData", "meterData", "rows"];
        const validSnapshot = requiredArrays.every(key => Array.isArray(data.results[key]));
        if (validSnapshot) savedResults = data.results;
    }

    return {
        components: importedComponents,
        wires: importedWires,
        results: savedResults
    };
}

document.getElementById("loadInput")
    .addEventListener("change", event => {

        const file = event.target.files[0];

        if (!file) return;

        const reader = new FileReader();

        reader.onload = () => {

            try {

                const data = JSON.parse(reader.result);
                const imported = validateCircuitFile(data);

                if (typeof P4 !== "undefined" && P4.live) {
                    stopSimulation("Loading saved circuit.");
                }
                saveHistory();

                components = imported.components;
                wires = imported.wires;

                selectedId = null;
                selectedWireId = null;

                renderAll();
                updateProperties();

                // Restore the saved answer snapshot when one exists.
                if (typeof P4 !== "undefined") {
                    P4.live = false;
                    P4.last = imported.results;
                    P4.flag = new Set();
                    stopDots();
                    gLabels.innerHTML = "";
                    if (P4.last) {
                        showLive(P4.last);
                        resultMessage.textContent = "Saved simulation results restored. Run the simulation to resume live updates.";
                    } else {
                        clearResults();
                    }
                } else {
                    clearResults();
                }

                setStatus(imported.results
                    ? "Circuit and saved simulation results loaded successfully."
                    : "Circuit loaded. No saved simulation results were found; run the simulation to calculate answers.");

            } catch (error) {

                alert(error.message || "Could not load this circuit file.");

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

    // Stop invalid numerical values before Gaussian elimination can spread them.
    if (!Array.isArray(matrix) || !Array.isArray(vector) || matrix.length !== n ||
        matrix.some(row => !Array.isArray(row) || row.length !== n || row.some(v => !Number.isFinite(v))) ||
        vector.some(v => !Number.isFinite(v))) {
        throw new Error("The circuit contains invalid numerical values. Check component values and connections.");
    }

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

        if (!Number.isFinite(pivot) || Math.abs(pivot) < 1e-12) {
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
                if (!Number.isFinite(A[k][j])) {
                    throw new Error("Numerical overflow while solving the circuit. Check component values.");
                }
            }
        }
    }

    const solution = A.map(row => row[n]);
    if (solution.some(value => !Number.isFinite(value))) {
        throw new Error("The solver produced a non-finite result. Check the circuit values and connections.");
    }
    return solution;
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
   KEYBOARD SHORTCUTS
========================================= */

document.addEventListener("keydown", event => {

    const tag = event.target.tagName;
    const typingInField =
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        event.target.isContentEditable;

    if (typingInField) return;

    const modifier = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();

    if (modifier && key === "z") {
        event.preventDefault();
        if (event.shiftKey) {
            redoAction();
        } else {
            undoAction();
        }
        return;
    }

    if (modifier && key === "y") {
        event.preventDefault();
        redoAction();
        return;
    }

    if (modifier && key === "s") {
        event.preventDefault();
        document.getElementById("saveBtn").click();
        return;
    }

    if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        deleteSelected();
        return;
    }

    if (key === "r") {
        document.getElementById("rotateBtn").click();
        return;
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



/* =========================================================
   PHASE 4/5 - Solver, live animation, live labels, meters
   Loaded AFTER the main code. Overrides runAnalysis() and
   hooks the render functions so everything updates live.
========================================================= */

const SVGNS = "http://www.w3.org/2000/svg";
const P4 = { live: false, last: null, flag: new Set(), edges: [], raf: 0, t0: 0, pending: false, down: null };

/* ---------- helpers ---------- */
const PREFIX = { resistor: "R", voltage: "V", current: "I", switch: "SW", voltmeter: "VM", ammeter: "AM", diode: "D", opamp: "U", ground: "GND" };
function labelOf(c) {
    const same = components.filter(x => x.type === c.type);
    return (PREFIX[c.type] || componentInfo[c.type].name) + (same.indexOf(c) + 1);
}
function eng(v, u) {
    if (!Number.isFinite(v)) return "—";
    const a = Math.abs(v);
    if (a < 1e-12) return "0 " + u;
    for (const [m, s] of [[1e9, "G"], [1e6, "M"], [1e3, "k"], [1, ""], [1e-3, "m"], [1e-6, "µ"], [1e-9, "n"]]) {
        if (a >= m * 0.9995) return Number((v / m).toPrecision(4)) + " " + s + u;
    }
    return Number((v * 1e12).toPrecision(4)) + " p" + u;
}
/* Currents are always shown in milliamps. */
function fmtmA(v) {
    if (!Number.isFinite(v)) return "—";
    const m = v * 1000;
    if (Math.abs(m) < 1e-9) return "0 mA";
    let s = Number(m.toPrecision(4)).toString();
    if (/e/i.test(s)) s = m.toExponential(2);
    return s + " mA";
}
const meterResults = document.getElementById("meterResults");
const meterSection = document.getElementById("meterSection");
function fail(msg, ids = []) { const e = new Error(msg); e.ids = ids; throw e; }

/* =========================================================
   SOLVER (MNA). Closed switch / ammeter = 0 V source, so it is exact.
   Every failure gives a specific message and highlights parts.
========================================================= */
function runAnalysis() {
    if (!components.length) throw new Error("Place components on the grid first.");
    if (!components.some(c => c.type === "ground")) fail("Missing ground: place a ground component and connect it to the circuit.");
    const net = buildCircuitNodes();
    const wirePointKeys = new Set();
    wires.forEach(w => {
        (w.points || []).forEach(p => wirePointKeys.add(pointKey(p)));
        for (let i=0;i<(w.points||[]).length-1;i++) pointsAlongSegment(w.points[i],w.points[i+1]).forEach(p=>wirePointKeys.add(pointKey(p)));
    });
    const owners = new Map();
    const electrical = new Set(["resistor","voltage","current","ground","switch","voltmeter","ammeter","diode","opamp"]);
    components.forEach(c => { if (!electrical.has(c.type)) return; terminalPositions(c).forEach(p=>{const k=pointKey(p);if(!owners.has(k))owners.set(k,[]);owners.get(k).push(c.id);}); });
    const dangling = components.filter(c => c.type === "resistor" && terminalPositions(c).some(p => !wirePointKeys.has(pointKey(p)) && !(owners.get(pointKey(p))||[]).some(id=>id!==c.id)));
    if (dangling.length) fail(`Unconnected resistor terminal: ${dangling.map(labelOf).join(", ")}. Connect both ends.`,dangling.map(c=>c.id));

    const active = components.filter(c => ["resistor","voltage","current","ammeter","diode","opamp"].includes(c.type) || (c.type==="switch" && c.state==="closed"));
    const openSwitches = components.filter(c=>c.type==="switch"&&c.state==="open");
    if (!active.length && !openSwitches.length) fail("Add at least one electrical component.");
    const nodeMap = new Map(), nd = new Map();
    active.forEach(c=>nd.set(c.id,terminalPositions(c).map(p=>{const raw=net.getNode(p);if(raw===-1)return -1;if(!nodeMap.has(raw))nodeMap.set(raw,nodeMap.size);return nodeMap.get(raw);} )));
    const N=nodeMap.size, V=(n,x)=>n<0?0:x[n];
    const voltageParts=active.filter(c=>c.type==="voltage" || c.type==="ammeter" || (c.type==="switch"&&c.state==="closed"));
    const opamps=active.filter(c=>c.type==="opamp");
    const M=N+voltageParts.length+opamps.length;
    const diodeState=new Map(active.filter(c=>c.type==="diode").map(c=>[c.id,0]));
    let x=Array(M).fill(0), converged=false, lastRows=[];
    for(let iter=0;iter<100;iter++){
        const A=Array.from({length:M},()=>Array(M).fill(0)), z=Array(M).fill(0);
        const stampConductance=(a,b,g,ieq=0)=>{if(a>=0){A[a][a]+=g;z[a]-=ieq;}if(b>=0){A[b][b]+=g;z[b]+=ieq;}if(a>=0&&b>=0){A[a][b]-=g;A[b][a]-=g;}};
        active.forEach(c=>{
            const [a,b]=nd.get(c.id);
            if(c.type==="resistor"){
                if(!(Number.isFinite(c.value)&&c.value>0))fail(`${labelOf(c)} needs resistance greater than zero.`,[c.id]);
                stampConductance(a,b,1/c.value);
            } else if(c.type==="current"){
                if(!Number.isFinite(c.value))fail(`${labelOf(c)} has an invalid current value.`,[c.id]);
                if(a>=0)z[a]-=c.value;if(b>=0)z[b]+=c.value;
            } else if(c.type==="diode"){
                const vd=V(a,x)-V(b,x), Is=1e-12, Vt=0.02585;
                const exponent=Math.max(-40,Math.min(40,vd/Vt));
                const ev=Math.exp(exponent), current=Is*(ev-1), g=Math.max(Is/Vt*ev,1e-12);
                const ieq=current-g*vd; diodeState.set(c.id,current); stampConductance(a,b,g,ieq);
            }
        });
        voltageParts.forEach((c,i)=>{
            const [a,b]=nd.get(c.id),k=N+i;
            if(c.type==="voltage"&&!Number.isFinite(c.value))fail(`${labelOf(c)} has an invalid voltage.`,[c.id]);
            if(a>=0){A[a][k]+=1;A[k][a]+=1;}if(b>=0){A[b][k]-=1;A[k][b]-=1;}
            z[k]=c.type==="voltage"?c.value:0;
        });
        opamps.forEach((c,i)=>{
            const [minus,plus,out]=nd.get(c.id),k=N+voltageParts.length+i;
            // Finite-gain DC op-amp model with per-component configurable supply rails.
            const raw=100000*(V(plus,x)-V(minus,x));
            const positiveRail = Number(c.supplyPositive ?? 12);
            const negativeRail = Number(c.supplyNegative ?? -12);
            const saturatedRail = raw >= positiveRail ? positiveRail : (raw <= negativeRail ? negativeRail : null);
            if(saturatedRail !== null){
                if(out>=0){A[out][k]+=1;A[k][out]+=1;}
                z[k]=saturatedRail;
            } else {
                if(out>=0){A[out][k]+=1;A[k][out]+=1;}
                if(plus>=0){A[k][plus]-=100000;}
                if(minus>=0){A[k][minus]+=100000;}
            }
        });
        let next;
        try{next=solveLinear(A,z);}catch(e){fail((e.message||"Solver error.")+" Check floating inputs, feedback, and ground connections.",active.map(c=>c.id));}
        const delta=Math.max(...next.map((v,i)=>Math.abs(v-x[i])));
        x=next;
        if(delta<1e-8){converged=true;break;}
    }
    if(!converged && active.some(c=>c.type==="diode")) fail("Diode solver did not converge. Check diode direction, resistor values, and circuit connections.",active.filter(c=>c.type==="diode").map(c=>c.id));

    const rows=[];
    active.forEach(c=>{
        const ns=nd.get(c.id),a=ns[0],b=ns[1],dv=V(a,x)-V(b,x);let I=0;
        if(c.type==="resistor")I=dv/c.value;
        else if(c.type==="current")I=c.value;
        else if(c.type==="diode")I=diodeState.get(c.id)||0;
        else {const i=voltageParts.indexOf(c);if(i>=0)I=x[N+i];}
        const P=dv*I;if(![dv,I,P].every(Number.isFinite))fail(`${labelOf(c)} produced an invalid result.`,[c.id]);
        rows.push({c,I,dv,P});
    });
    // Report op-amp output current as the current required by the idealized output stage.
    opamps.forEach(c=>{const [mn,pl,out]=nd.get(c.id);const vo=V(out,x),vplus=V(pl,x),vminus=V(mn,x);rows.push({c,I:0,dv:vo,P:0,opamp:true,inputs:{vplus,vminus}});});
    openSwitches.forEach(c=>rows.push({c,I:0,dv:0,P:0,open:true}));
    components.filter(c=>c.type==="voltmeter").forEach(c=>{
        const ns=terminalPositions(c).map(p=>{const raw=net.getNode(p);return raw===-1?-1:(nodeMap.has(raw)?nodeMap.get(raw):undefined);});
        if(ns.includes(undefined))fail(`${labelOf(c)} is not connected. Wire both terminals.`,[c.id]);
        rows.push({c,I:0,dv:V(ns[0],x)-V(ns[1],x),P:0,meter:true});
    });
    const nodeData=[...Array.from(nodeMap.entries()).map(([raw,index])=>({name:`Node ${index+1}`,voltage:x[index],raw,pt:active.flatMap(terminalPositions).find(p=>net.getNode(p)===raw)})),{name:"Ground",voltage:0}];
    const currentData=rows.filter(r=>r.c.type!=="voltmeter"&&!r.opamp).map(r=>({name:labelOf(r.c),id:r.c.id,current:r.c.type==="voltage"?-r.I:r.I,note:r.c.type==="voltage"?"delivered":""}));
    const powerData=rows.filter(r=>r.c.type!=="voltmeter"&&!r.opamp).map(r=>({name:labelOf(r.c),id:r.c.id,power:r.P}));
    const meterData=rows.filter(r=>r.c.type==="voltmeter"||r.c.type==="ammeter").map(r=>({name:labelOf(r.c),id:r.c.id,kind:r.c.type,value:r.c.type==="voltmeter"?r.dv:r.I}));
    return {nodeData,currentData,powerData,meterData,rows};
}

/* =========================================================
   WIRE CURRENTS -> animated dots
   Wires are ideal, so currents follow from KCL on a spanning
   tree of each connected wire network.
========================================================= */
function buildFlows(rows) {
    const adj = new Map(), inj = new Map();
    const link = (a, b) => { (adj.get(a) || adj.set(a, new Set()).get(a)).add(b); };
    wires.forEach(w => {
        for (let i = 0; i < w.points.length - 1; i++) {
            const s = pointsAlongSegment(w.points[i], w.points[i + 1]);
            for (let j = 1; j < s.length; j++) { const a = pointKey(s[j - 1]), b = pointKey(s[j]); link(a, b); link(b, a); }
        }
    });
    const add = (p, v) => { const k = pointKey(p); inj.set(k, (inj.get(k) || 0) + v); };
    rows.forEach(r => { if (r.open || r.opamp) return; const t = terminalPositions(r.c); add(t[0], -r.I); add(t[1], r.I); });
    const gKeys = new Set(components.filter(c => c.type === "ground").map(c => pointKey(terminalPositions(c)[0])));

    const seen = new Set(), edges = [];
    adj.forEach((_, root) => {
        if (seen.has(root)) return;
        const order = [root], par = new Map([[root, null]]);
        seen.add(root);
        for (let i = 0; i < order.length; i++) adj.get(order[i]).forEach(n => {
            if (!seen.has(n)) { seen.add(n); par.set(n, order[i]); order.push(n); }
        });
        let tot = 0; order.forEach(k => tot += inj.get(k) || 0);
        const gk = order.find(k => gKeys.has(k));
        if (gk) inj.set(gk, (inj.get(gk) || 0) - tot);          // ground absorbs the balance
        const sub = new Map(order.map(k => [k, inj.get(k) || 0]));
        for (let i = order.length - 1; i > 0; i--) {
            const k = order[i], p = par.get(k), s = sub.get(k);
            sub.set(p, sub.get(p) + s);
            const I = Math.abs(s);
            if (I < 1e-12) continue;
            const [from, to] = (s > 0 ? [k, p] : [p, k]).map(q => q.split(",").map(Number));
            const lg = Math.log10(I);
            edges.push({
                x1: from[0] * CELL, y1: from[1] * CELL, x2: to[0] * CELL, y2: to[1] * CELL,
                sp: Math.min(160, Math.max(10, 15 + 22 * (lg + 6))),     // px/s grows with current
                r: Math.min(4.2, Math.max(2.2, 2.2 + 0.35 * (lg + 6)))   // dot size grows with current
            });
        }
    });
    return edges;
}

/* ---------- overlay layer (labels + dots) ---------- */
const liveLayer = document.createElementNS(SVGNS, "svg");
liveLayer.setAttribute("class", "live-layer");
liveLayer.setAttribute("width", CANVAS_WIDTH);
liveLayer.setAttribute("height", CANVAS_HEIGHT);
const gLabels = document.createElementNS(SVGNS, "g"), gDots = document.createElementNS(SVGNS, "g");
liveLayer.append(gDots, gLabels);
circuitCanvas.appendChild(liveLayer);
const dotPool = [];

function frame(ts) {
    P4.raf = requestAnimationFrame(frame);
    const t = (ts - P4.t0) / 1000, S = 10;
    let n = 0;
    for (const e of P4.edges) {
        const phi = (e.sp * t) % S, horiz = e.y1 === e.y2;
        const q1 = horiz ? e.x1 : e.y1, q2 = horiz ? e.x2 : e.y2;
        const dir = Math.sign(q2 - q1), lo = Math.min(q1, q2), hi = Math.max(q1, q2);
        for (let m = Math.ceil((lo - dir * phi) / S); ; m++) {
            const q = m * S + dir * phi;
            if (q >= hi) break;
            if (q < lo) continue;
            let d = dotPool[n++];
            if (!d) { d = document.createElementNS(SVGNS, "circle"); d.setAttribute("class", "current-dot"); gDots.appendChild(d); dotPool.push(d); }
            d.setAttribute("cx", horiz ? q : e.y1 === e.y2 ? q : e.x1);
            d.setAttribute("cy", horiz ? e.y1 : q);
            d.setAttribute("r", e.r);
            d.style.display = "";
        }
    }
    for (let i = n; i < dotPool.length; i++) dotPool[i].style.display = "none";
}
function stopDots() {
    cancelAnimationFrame(P4.raf); P4.raf = 0; P4.edges = [];
    dotPool.forEach(d => d.style.display = "none");
}
function addText(x, y, text, cls, anchor = "middle") {
    const t = document.createElementNS(SVGNS, "text");
    t.setAttribute("x", x); t.setAttribute("y", y); t.setAttribute("class", cls); t.setAttribute("text-anchor", anchor);
    t.textContent = text; gLabels.appendChild(t);
}
function drawLive() {
    gLabels.innerHTML = "";
    if (!P4.live || !P4.last) { stopDots(); return; }
    P4.last.nodeData.forEach(n => { if (n.pt) addText(n.pt.x * CELL, n.pt.y * CELL - 9, eng(n.voltage, "V"), "live-v"); });
    P4.last.rows.forEach(r => {
        if (r.open) return;
        const c = r.c;
        if (c.type === "ground") return;
        let text, cls = "live-i";
        if (c.type === "voltmeter") { text = eng(r.dv, "V"); cls = "live-m"; }
        else if (c.type === "ammeter") { text = fmtmA(r.I); cls = "live-m"; }
        else if (c.type === "opamp") { text = eng(r.dv, "V"); cls = "live-v"; }
        else text = fmtmA(c.type === "voltage" ? -r.I : r.I);
        if (c.rotation % 180 === 0) addText(c.x * CELL, c.y * CELL + 50, text, cls);
        else addText(c.x * CELL + 30, c.y * CELL + 4, text, cls, "start");
    });
    P4.edges = buildFlows(P4.last.rows);
    if (!P4.raf) { P4.t0 = performance.now(); P4.raf = requestAnimationFrame(frame); }
}

/* ---------- results panel ---------- */
/* Op-amp output voltage Vo (output pin measured to ground). */
function showOpampOutputs(r) {
    let section = document.getElementById("opampSection");
    if (!section) {
        section = document.createElement("div");
        section.id = "opampSection";
        section.innerHTML = '<h3>Op-Amp Output (Vo)</h3><div id="opampResults"></div>';
        resultsContent.prepend(section);
    }
    const list = section.querySelector("#opampResults");
    list.innerHTML = "";
    const opampRows = r.rows.filter(row => row.opamp);
    section.hidden = !opampRows.length;
    opampRows.forEach(row => {
        const high = Number(row.c.supplyPositive ?? 12);
        const low = Number(row.c.supplyNegative ?? -12);
        const state = row.dv >= high - 1e-6 ? " (saturated at +V)"
            : row.dv <= low + 1e-6 ? " (saturated at −V)" : "";
        addResultRow(list, `${labelOf(row.c)} Vo`, eng(row.dv, "V") + state);
    });
}
function setIndicator(color) { document.querySelector(".result-indicator").style.background = color; }
function showLive(r) {
    nodeResults.innerHTML = currentResults.innerHTML = powerResults.innerHTML = meterResults.innerHTML = "";
    showOpampOutputs(r);
    meterSection.hidden = !r.meterData.length;
    r.meterData.forEach(m => addResultRow(meterResults, m.name, m.kind === "voltmeter" ? eng(m.value, "V") : fmtmA(m.value)));
    r.nodeData.forEach(n => addResultRow(nodeResults, n.name, eng(n.voltage, "V")));
    r.currentData.forEach(i => addResultRow(currentResults, i.name, fmtmA(i.current) + (i.note ? " (" + i.note + ")" : "")));
    let sup = 0, abs = 0;
    r.powerData.forEach(p => {
        if (p.power < -1e-15) sup -= p.power; else abs += p.power;
        addResultRow(powerResults, p.name, eng(Math.abs(p.power), "W") + (p.power < -1e-15 ? " supplied" : " absorbed"));
    });
    addResultRow(powerResults, "Total", `${eng(sup, "W")} in / ${eng(abs, "W")} out`);
    resultsContent.hidden = false;
    resultMessage.hidden = false;
    resultMessage.className = "result-message success";
    resultMessage.textContent = "Live simulation running. Diodes use a Shockley model; op-amps use finite gain (100,000) and clip at their supply rails.";
    setIndicator("var(--success)");
}
function showError(e) {
    resultsContent.hidden = true;
    resultMessage.hidden = false;
    resultMessage.className = "result-message error";
    resultMessage.textContent =
        (e && typeof e.message === "string" && e.message.trim())
            ? e.message
            : "Simulation stopped because of an unexpected circuit error. Check the connections and component values.";
    // Errors are reported without inserting, moving, or changing components.
    setIndicator("var(--danger)");
}
function applyTags() {
    componentLayer.querySelectorAll(".component").forEach(el => {
        const c = components.find(x => x.id === el.dataset.id);
        if (!c) return;
        const tag = el.querySelector(".component-name-tag");
        if (tag && PREFIX[c.type]) tag.textContent = labelOf(c);
        el.classList.toggle("flagged", P4.flag.has(c.id));
    });
}

/* ---------- live refresh ---------- */
function liveRefresh() {
    P4.pending = false;
    if (!P4.live) return;
    try {
        P4.last = runAnalysis();
        P4.flag = new Set();
        showLive(P4.last);
        setStatus("Simulation running.");
    } catch (e) {
        P4.last = null;
        P4.flag = new Set((e && Array.isArray(e.ids)) ? e.ids : []);
        showError(e);
        const message = (e && typeof e.message === "string")
            ? e.message
            : "Unexpected simulation error.";
        setStatus("Simulation paused: " + message.split(":")[0]);
    }

    try {
        applyTags();
        drawLive();
    } catch (displayError) {
        P4.last = null;
        P4.flag = new Set();
        stopDots();
        gLabels.innerHTML = "";
        showError(new Error("The circuit results could not be displayed safely. Check the circuit and run again."));
    }
}
function schedule() {
    if (!P4.live || P4.pending) return;
    P4.pending = true; requestAnimationFrame(liveRefresh);
}

/* ---------- hooks into the main render functions ---------- */
const _renderComponents = renderComponents, _renderWires = renderWires, _clearResults = clearResults;
renderComponents = function () { _renderComponents(); applyTags(); schedule(); };
renderWires = function () { _renderWires(); schedule(); };
clearResults = function () { if (P4.live) schedule(); else _clearResults(); };

/* ---------- Run / Stop button (replaces the old one-shot handler) ---------- */
const oldRun = document.getElementById("runBtn"), runBtn = oldRun.cloneNode(true);
oldRun.replaceWith(runBtn);
function stopSimulation(message) {
    if (!P4.live) return;
    P4.live = false;
    runBtn.textContent = "▶ Run Simulation";
    runBtn.classList.remove("running");
    P4.last = null; P4.flag = new Set();
    stopDots(); gLabels.innerHTML = "";
    applyTags(); _clearResults();
    setStatus(message || "Simulation stopped.");
}
runBtn.addEventListener("click", () => {
    if (P4.live) { stopSimulation(); return; }
    P4.live = true;
    runBtn.textContent = "■ Stop Simulation";
    runBtn.classList.add("running");
    liveRefresh();
});

/* ---------- flip switches while running ---------- */
function toggleSwitch(c) {
    saveHistory();
    c.state = c.state === "closed" ? "open" : "closed";
    selectedId = c.id; selectedWireId = null;
    renderComponents(); updateProperties();
    setStatus(`${labelOf(c)} is now ${c.state}.`);
}
componentLayer.addEventListener("pointerdown", e => { P4.down = [e.clientX, e.clientY]; }, true);
componentLayer.addEventListener("click", e => {
    const el = e.target.closest(".component");
    if (!el || !P4.live || activeTool !== "select" || placementType || !P4.down) return;
    if (Math.hypot(e.clientX - P4.down[0], e.clientY - P4.down[1]) > 4) return;   // it was a drag
    const c = components.find(x => x.id === el.dataset.id);
    if (c && c.type === "switch") toggleSwitch(c);
}, true);
document.addEventListener("keydown", e => {
    if (e.code !== "Space" || ["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(e.target.tagName)) return;
    const c = getSelectedComponent();
    if (c && c.type === "switch") { e.preventDefault(); toggleSwitch(c); }
});

/* ---------- Properties panel shows the name (R1, V1 ...) ---------- */
const _updateProperties = updateProperties;
updateProperties = function () {
    _updateProperties();
    const c = getSelectedComponent();
    if (c) propertyName.textContent = labelOf(c) + " – " + componentInfo[c.type].name;
};

/* ---------- Clear All ---------- */
function clearAll() {
    if (components.length === 0 && wires.length === 0) {
        setStatus("The grid is already empty.");
        return;
    }
    if (!confirm("Clear the whole grid and start a new circuit?\n(You can undo this with Ctrl+Z.)")) return;

    stopSimulation();
    saveHistory();

    components = [];
    wires = [];
    selectedId = null;
    selectedWireId = null;
    wireDrawing = null;
    componentDragging = null;
    placementType = null;
    activeTool = "select";

    document.querySelectorAll(".library-item").forEach(item => item.classList.remove("active"));
    updateToolButtons();

    renderAll();
    updateProperties();
    _clearResults();

    setStatus("Grid cleared. Ready for a new circuit (Ctrl+Z to undo).");
}
document.getElementById("clearAllBtn").addEventListener("click", clearAll);

if (typeof module !== "undefined") module.exports = { runAnalysis, buildFlows };





/* ---------- Optional browser-session recovery ---------- */
const RECOVERY_KEY = "dcCircuitStudioRecoveryV12";
function saveRecoverySnapshot() {
    try {
        const snapshot = {
            components,
            wires,
            results: (typeof P4 !== "undefined" && P4.last)
                ? JSON.parse(JSON.stringify(P4.last))
                : null
        };
        localStorage.setItem(RECOVERY_KEY, JSON.stringify(snapshot));
    } catch (error) {
        // Browser storage may be unavailable or full; the normal JSON Save still works.
    }
}
function restoreRecoverySnapshot() {
    try {
        const raw = localStorage.getItem(RECOVERY_KEY);
        if (!raw) return false;
        const snapshot = validateCircuitFile(JSON.parse(raw));
        if (!snapshot.components.length && !snapshot.wires.length) return false;
        components = snapshot.components;
        wires = snapshot.wires;
        selectedId = null;
        selectedWireId = null;
        renderAll();
        updateProperties();
        if (snapshot.results && typeof P4 !== "undefined") {
            P4.last = snapshot.results;
            showLive(P4.last);
            resultMessage.textContent = "Recovered circuit and last saved results from this browser.";
        } else {
            clearResults();
        }
        setStatus("Previous circuit recovered from this browser.");
        return true;
    } catch (error) {
        return false;
    }
}

/* CHECK MY ANSWER: compares a student's value with the last solved result. */
(function addAnswerChecker(){
    const host=document.querySelector(".results-section");
    if(!host)return;
    const panel=document.createElement("div");panel.className="answer-checker";
    panel.innerHTML=`<h3>Check My Answer</h3><label for="answerTarget">Compare result</label><select id="answerTarget"></select><label for="answerInput">Your answer</label><div class="answer-input-row"><input id="answerInput" type="number" step="any" placeholder="Enter value"><select id="answerUnit"><option value="V">V</option><option value="mA">mA</option><option value="A">A</option></select></div><button type="button" id="checkAnswerBtn">Check Answer</button><p id="answerFeedback" aria-live="polite">Run the simulation first.</p>`;
    host.appendChild(panel);
    const target=panel.querySelector("#answerTarget"),input=panel.querySelector("#answerInput"),unit=panel.querySelector("#answerUnit"),feedback=panel.querySelector("#answerFeedback");
    function fill(){target.innerHTML="";if(!P4.last){feedback.textContent="Run the simulation first.";return;}P4.last.nodeData.forEach(n=>{if(n.name!=="Ground"){const o=document.createElement("option");o.value="node:"+n.name;o.textContent=n.name+" voltage";target.appendChild(o);}});P4.last.currentData.forEach(r=>{const o=document.createElement("option");o.value="current:"+r.id;o.textContent=r.name+" current";target.appendChild(o);});P4.last.rows.filter(r=>r.opamp).forEach(r=>{const o=document.createElement("option");o.value="vo:"+r.c.id;o.textContent=labelOf(r.c)+" Vo";target.appendChild(o);});}
    const oldShow=showLive;showLive=function(r){oldShow(r);fill();};
    panel.querySelector("#checkAnswerBtn").addEventListener("click",()=>{
        if(!P4.last){feedback.textContent="Run the simulation first.";return;}
        const entered=Number(input.value);if(input.value.trim()===""||!Number.isFinite(entered)){feedback.textContent="Enter a valid number.";return;}
        const [kind,key]=target.value.split(":");let actual;
        if(kind==="node"){const item=P4.last.nodeData.find(n=>n.name===key);actual=item?.voltage;}
        else if(kind==="vo"){actual=P4.last.rows.find(r=>r.opamp&&r.c.id===key)?.dv;}
        else{const item=P4.last.currentData.find(n=>n.id===key);actual=item?.current;}
        if(!Number.isFinite(actual)){feedback.textContent="That result is not available.";return;}
        let submitted=entered;if(unit.value==="mA")submitted/=1000;
        if((unit.value==="V")===(kind==="current")){feedback.textContent="Choose V for voltage, or mA/A for current.";return;}
        const error=Math.abs(submitted-actual),tol=Math.max(1e-6,Math.abs(actual)*0.01);
        feedback.textContent=error<=tol?`Correct (within 1% tolerance). Simulator: ${formatValue(actual)} ${kind==="current"?"A":"V"}.`:`Not quite. Simulator: ${formatValue(actual)} ${kind==="current"?"A":"V"}; difference: ${formatValue(error)}.`;
        feedback.className=error<=tol?"answer-correct":"answer-incorrect";
    });
})();

/* =========================================
   INITIALIZATION
========================================= */

renderAll();
updateProperties();
updateZoom();
clearResults();
const _renderAllRecovery = renderAll;
renderAll = function () {
    _renderAllRecovery();
    saveRecoverySnapshot();
};
restoreRecoverySnapshot();

// Keep a lightweight recovery copy after circuit edits and successful live calculations.
const _saveHistoryRecovery = saveHistory;
saveHistory = function () {
    _saveHistoryRecovery();
    saveRecoverySnapshot();
};
const _liveRefreshRecovery = liveRefresh;
liveRefresh = function () {
    _liveRefreshRecovery();
    if (P4.last) saveRecoverySnapshot();
};
window.addEventListener("beforeunload", saveRecoverySnapshot);
