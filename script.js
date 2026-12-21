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
        name: "Diode (Visual)",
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
                <svg class="opamp-svg" viewBox="0 0 100 64" aria-label="Operational amplifier">
                    <path d="M32 5 L32 59 L82 32 Z" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linejoin="round"/>
                    <path d="M0 18 H32 M0 46 H32 M82 32 H100" stroke="currentColor" stroke-width="2.2" fill="none"/>
                    <text x="39" y="22" font-size="13" font-weight="bold" fill="currentColor">−</text>
                    <text x="39" y="49" font-size="13" font-weight="bold" fill="currentColor">+</text>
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

            if (component.type === "ground" || component.type === "opamp") {
                return "";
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
            version: "1.1",
            savedAt: new Date().toISOString(),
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
            state: item.state === "open" ? "open" : "closed"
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

    return {
        components: importedComponents,
        wires: importedWires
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

                saveHistory();

                components = imported.components;
                wires = imported.wires;

                selectedId = null;
                selectedWireId = null;

                renderAll();
                updateProperties();
                clearResults();

                setStatus("Circuit loaded successfully.");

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
    if (components.length === 0) throw new Error("Place components on the grid first.");

    // Missing ground is a validation error only. Never modify the user's
    // circuit automatically; the user must place and wire a ground manually.
    if (!components.some(c => c.type === "ground")) {
        fail("Missing ground: place a ground component and connect it to the circuit.");
    }

    const net = buildCircuitNodes();

    // A resistor terminal must physically meet a wire or another component
    // terminal. Merely having a resistor attached to a node does not make its
    // free end a valid circuit connection.
    const wirePointKeys = new Set();
    wires.forEach(wire => {
        (wire.points || []).forEach(point => wirePointKeys.add(pointKey(point)));
        for (let i = 0; i < (wire.points || []).length - 1; i++) {
            pointsAlongSegment(wire.points[i], wire.points[i + 1])
                .forEach(point => wirePointKeys.add(pointKey(point)));
        }
    });
    // Record which component owns each terminal coordinate. A resistor end
    // is connected only when a wire reaches that coordinate OR a terminal
    // belonging to a different component is located there. Do not count the
    // resistor's own terminal as a connection.
    const terminalOwners = new Map();
    // Diode and op-amp symbols are visual-only in this simulator, so they
    // must not make an otherwise open resistor terminal look connected.
    const electricalTerminalTypes = new Set([
        "resistor", "voltage", "current", "ground",
        "switch", "voltmeter", "ammeter"
    ]);
    components.forEach(component => {
        if (!electricalTerminalTypes.has(component.type)) return;
        terminalPositions(component).forEach(point => {
            const key = pointKey(point);
            if (!terminalOwners.has(key)) terminalOwners.set(key, []);
            terminalOwners.get(key).push(component.id);
        });
    });

    const danglingResistors = components.filter(component => {
        if (component.type !== "resistor") return false;
        return terminalPositions(component).some(point => {
            const key = pointKey(point);
            const otherComponentAtTerminal =
                (terminalOwners.get(key) || []).some(id => id !== component.id);
            return !wirePointKeys.has(key) && !otherComponentAtTerminal;
        });
    });
    if (danglingResistors.length) {
        fail(`Unconnected resistor terminal: ${danglingResistors.map(labelOf).join(", ")}. Connect both ends of each resistor with a wire or another component terminal.`, danglingResistors.map(c => c.id));
    }

    const live = c => ["resistor", "voltage", "current", "ammeter"].includes(c.type) || (c.type === "switch" && c.state === "closed");
    const els = components.filter(live);
    const openSw = components.filter(c => c.type === "switch" && c.state === "open");
    if (els.length === 0 && openSw.length === 0) throw new Error("Add at least one resistor, source or switch.");

    // Compact node numbering (only nodes touched by active parts).
    const idx = new Map(), nodePt = [], nd = new Map();
    els.forEach(c => nd.set(c.id, terminalPositions(c).map(p => {
        const n = net.getNode(p);
        if (n === -1) return -1;
        if (!idx.has(n)) { idx.set(n, idx.size); nodePt.push(p); }
        return idx.get(n);
    })));
    const N = idx.size, key = n => "n" + n;

    // 1) Shorted / conflicting ideal branches (voltage sources, closed switches).
    const ideal = new DisjointSet(), redundant = new Set();
    els.filter(c => c.type === "switch" || c.type === "ammeter").forEach(c => {
        const [a, b] = nd.get(c.id);
        if (ideal.find(key(a)) === ideal.find(key(b))) redundant.add(c.id); else ideal.union(key(a), key(b));
    });
    els.filter(c => c.type === "voltage").forEach(c => {
        const [a, b] = nd.get(c.id);
        if (ideal.find(key(a)) === ideal.find(key(b)))
            fail(`${labelOf(c)} is short-circuited or conflicts with another voltage source / closed switch (its terminals are already joined by wire).`, [c.id]);
        ideal.union(key(a), key(b));
    });

    // 2) Floating parts: every node needs a conducting path to ground.
    const cond = new DisjointSet();
    els.forEach(c => { if (c.type !== "current") { const [a, b] = nd.get(c.id); cond.union(key(a), key(b)); } });
    const g = cond.find(key(-1));
    const bad = els.filter(c => nd.get(c.id).some(n => n !== -1 && cond.find(key(n)) !== g));
    if (bad.length) fail(`Floating node: ${bad.map(labelOf).join(", ")} ha${bad.length > 1 ? "ve" : "s"} no path to ground. Check wires, terminals, open switches, or connect it to ground.`, bad.map(c => c.id));

    // 3) Stamp.
    const vs = els.filter(c => c.type === "voltage" || ((c.type === "switch" || c.type === "ammeter") && !redundant.has(c.id)));
    const sz = N + vs.length;
    const A = Array.from({ length: sz }, () => Array(sz).fill(0)), z = Array(sz).fill(0);
    els.forEach(c => {
        const [a, b] = nd.get(c.id);
        if (c.type === "resistor") {
            if (!Number.isFinite(c.value) || !(c.value > 0)) fail(`${labelOf(c)} needs a finite resistance greater than zero.`, [c.id]);
            const gc = 1 / c.value;
            if (a >= 0) A[a][a] += gc;
            if (b >= 0) A[b][b] += gc;
            if (a >= 0 && b >= 0) { A[a][b] -= gc; A[b][a] -= gc; }
        } else if (c.type === "current") {
            if (!Number.isFinite(c.value)) fail(`${labelOf(c)} has an invalid current value.`, [c.id]);
            if (a >= 0) z[a] -= c.value;
            if (b >= 0) z[b] += c.value;
        } else if (c.type === "voltage" && !Number.isFinite(c.value)) fail(`${labelOf(c)} has an invalid value.`, [c.id]);
    });
    vs.forEach((c, i) => {
        const [a, b] = nd.get(c.id), r = N + i;
        if (a >= 0) { A[a][r] += 1; A[r][a] += 1; }
        if (b >= 0) { A[b][r] -= 1; A[r][b] -= 1; }
        z[r] = c.type === "voltage" ? c.value : 0;
    });

    let x;
    try { x = solveLinear(A, z); }
    catch (e) {
        const message = e && e.message ? e.message : "Unknown solver error.";
        fail(`${message} No unique solution may indicate floating nodes, current sources without a return path, or conflicting sources.`, els.map(c => c.id));
    }

    // 4) Results.
    const V = n => n < 0 ? 0 : x[n];
    const rows = els.map(c => {
        const [a, b] = nd.get(c.id), dv = V(a) - V(b);
        const I = c.type === "resistor" ? dv / c.value : c.type === "current" ? c.value : (vs.indexOf(c) < 0 ? 0 : x[N + vs.indexOf(c)]);
        const P = dv * I;
        if (![dv, I, P].every(Number.isFinite)) {
            fail(`${labelOf(c)} produced an invalid result. Check its value and connections.`, [c.id]);
        }
        return { c, I, dv, P };
    });
    openSw.forEach(c => rows.push({ c, I: 0, dv: 0, P: 0, open: true }));

    // Ideal voltmeters: infinite resistance, they only read the voltage a - b.
    components.filter(c => c.type === "voltmeter").forEach(c => {
        const t = terminalPositions(c).map(p => {
            const n = net.getNode(p);
            if (n === -1) return -1;
            return idx.has(n) ? idx.get(n) : undefined;
        });
        if (t.includes(undefined))
            fail(`${labelOf(c)} is not connected to the circuit. Wire both of its terminals to points in the circuit.`, [c.id]);
        rows.push({ c, I: 0, dv: V(t[0]) - V(t[1]), P: 0, meter: true });
    });

    const nodeData = nodePt.map((p, i) => ({ name: `Node ${i + 1}`, voltage: x[i], pt: p }));
    nodeData.push({ name: "Ground", voltage: 0 });
    const currentData = rows.filter(r => r.c.type !== "voltmeter").map(r => ({
        name: labelOf(r.c), id: r.c.id,
        current: r.c.type === "voltage" ? -r.I : r.I,         // sources: current delivered
        note: r.c.type === "voltage" ? "delivered" : ""
    }));
    const powerData = rows.filter(r => r.c.type !== "voltmeter").map(r => ({ name: labelOf(r.c), id: r.c.id, power: r.P }));
    const meterData = rows.filter(r => r.c.type === "voltmeter" || r.c.type === "ammeter").map(r => ({
        name: labelOf(r.c), id: r.c.id, kind: r.c.type,
        value: r.c.type === "voltmeter" ? r.dv : r.I
    }));
    return { nodeData, currentData, powerData, meterData, rows };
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
    rows.forEach(r => { if (r.open) return; const t = terminalPositions(r.c); add(t[0], -r.I); add(t[1], r.I); });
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
        else text = fmtmA(c.type === "voltage" ? -r.I : r.I);
        if (c.rotation % 180 === 0) addText(c.x * CELL, c.y * CELL + 50, text, cls);
        else addText(c.x * CELL + 30, c.y * CELL + 4, text, cls, "start");
    });
    P4.edges = buildFlows(P4.last.rows);
    if (!P4.raf) { P4.t0 = performance.now(); P4.raf = requestAnimationFrame(frame); }
}

/* ---------- results panel ---------- */
function setIndicator(color) { document.querySelector(".result-indicator").style.background = color; }
function showLive(r) {
    nodeResults.innerHTML = currentResults.innerHTML = powerResults.innerHTML = meterResults.innerHTML = "";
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
    const visual = components.some(c => c.type === "diode" || c.type === "opamp");
    resultMessage.textContent = "Live simulation running. Edit values, move parts or flip switches (click a switch, or press Space)." +
        (visual ? " Diodes and op-amps are visual only and ignored." : "");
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


/* =========================================
   INITIALIZATION
========================================= */

renderAll();
updateProperties();
updateZoom();
clearResults();

setStatus("Ready. Select a component to begin.");