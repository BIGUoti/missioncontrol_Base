(function () {
    const VALID_PASSWORDS = ["swsw", "grfr", "sksa", "lchi", "bigu", "guest"];
    const COLOR_OPTIONS = [
        "",
        "Red",
        "Blue",
        "Green",
        "Yellow",
        "White",
        "Grey",
        "Orange",
        "Purple"
    ];

    const COSMIC_SYMBOLS = [
        { id: "spiral", label: "Spiral", glyph: "✺" },
        { id: "triangleDot", label: "Triangle •", glyph: "▲•" },
        { id: "squareGrid", label: "Grid Square", glyph: "▦" },
        { id: "crescent", label: "Crescent", glyph: "☾" },
        { id: "star4", label: "Star ✦", glyph: "✦" },
        { id: "wave", label: "Wave", glyph: "≈" },
        { id: "infinity", label: "Infinity", glyph: "∞" },
        { id: "hex", label: "Hexagon", glyph: "⬣" },
        { id: "diamond", label: "Diamond", glyph: "◆" },
        { id: "circleDot", label: "Circle •", glyph: "⊙" },
        { id: "crosshair", label: "Crosshair", glyph: "⦿" },
        { id: "hourglass", label: "Hourglass", glyph: "⌛" }
    ];

    let setupUnlocked = false;
    let missionLocked = false;
    let timerInterval = null;
    let timeRemaining = 15 * 60;
    let overrideBuffer = "";
    let currentConfig = null;
    let isAstronautMode = false;

    const state = {
        wiring: {
            alpha: { wireCount: 3, colors: [], solution: new Set() },
            beta: { wireCount: 3, colors: [], solution: new Set() },
            gamma: { wireCount: 3, colors: [], solution: new Set() }
        },
        cosmic: {
            c1: { pattern: [] },
            c2: { pattern: [] }
        },
        thrusters: {
            t1: { target: 50 },
            t2: { target: 50 }
        },
        frequencies: {
            f1: { ch1: "", ch2: "", ch3: "" },
            f2: { ch1: "", ch2: "", ch3: "" }
        },
        lifeSupport: {
            o2: true,
            co2: true,
            temp: false,
            mode: "Active"
        },
        overrideCode: ""
    };

    function $(id) {
        return document.getElementById(id);
    }

    function playSound(id) {
        try {
            var el = document.getElementById(id);
            if (!el) return;
            el.currentTime = 0;
            el.play();
        } catch (e) {
            // fail silently if audio not available
        }
    }

    function pad(num) {
        return num.toString().padStart(2, "0");
    }

    function updateTimerDisplay() {
        const mins = Math.floor(timeRemaining / 60);
        const secs = timeRemaining % 60;
        $("countdownTimer").textContent = pad(mins) + ":" + pad(secs);
    }

    function setMissionStatus(active) {
        const el = $("missionStatus");
        el.classList.remove("offline", "active");
        if (active) {
            el.classList.add("active");
            el.textContent = "ACTIVE";
        } else {
            el.classList.add("offline");
            el.textContent = "OFFLINE";
        }
    }

    function startTimer() {
        if (timerInterval) return;
        timerInterval = setInterval(() => {
            if (timeRemaining > 0) {
                timeRemaining -= 1;
                updateTimerDisplay();
            } else {
                clearInterval(timerInterval);
                timerInterval = null;
            }
        }, 1000);
    }

    function stopTimer() {
        if (timerInterval) {
            clearInterval(timerInterval);
            timerInterval = null;
        }
    }

    function parseWireSolution(text) {
        const cleaned = (text || "").trim();
        const result = new Set();
        if (!cleaned) return result;
        const parts = cleaned.split(",");
        for (let part of parts) {
            part = part.trim();
            if (!part) continue;
            if (part.includes("-")) {
                const [startStr, endStr] = part.split("-");
                const start = parseInt(startStr, 10);
                const end = parseInt(endStr, 10);
                if (!isNaN(start) && !isNaN(end)) {
                    const lo = Math.min(start, end);
                    const hi = Math.max(start, end);
                    for (let i = lo; i <= hi; i++) {
                        result.add(i);
                    }
                }
            } else {
                const val = parseInt(part, 10);
                if (!isNaN(val)) {
                    result.add(val);
                }
            }
        }
        return result;
    }

    function shuffleArray(source) {
        const arr = source.slice();
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = arr[i];
            arr[i] = arr[j];
            arr[j] = tmp;
        }
        return arr;
    }


    // -------------------------
    // Astronaut-facing panel aliases (random per mission)
    // -------------------------
    const PANEL_SUFFIX = {
        alpha: "A-1",
        beta: "A-2",
        gamma: "A-3",
        cosmic1: "B-1",
        cosmic2: "B-2",
        thruster1: "C-1",
        thruster2: "C-2",
        freq1: "D-1",
        freq2: "D-2",
        lifeSupport: "E-5",
        override: "F-0",
        dummy: "AUX"
    };

    function randomPanelNumber() {
        // 4-digit panel number (keeps it punchy and readable)
        return Math.floor(1000 + Math.random() * 9000);
    }

    function generatePanelAliases() {
        const keys = Object.keys(PANEL_SUFFIX);
        const aliases = {};
        keys.forEach((key) => {
            const num = randomPanelNumber();
            const suffix = PANEL_SUFFIX[key];
            aliases[key] = {
                number: num,
                suffix: suffix,
                astronautTitle: "Panel " + num + " (" + suffix + ")"
            };
        });
        return aliases;
    }

    function generateManualTitles() {
        // Keep manuals generic + numbered by type
        return {
            alpha: "Wiring Manual 1",
            beta: "Wiring Manual 2",
            gamma: "Wiring Manual 3",
            cosmic1: "Cosmic Manual 1",
            cosmic2: "Cosmic Manual 2",
            thruster1: "Thruster Manual 1",
            thruster2: "Thruster Manual 2",
            freq1: "Frequency Manual 1",
            freq2: "Frequency Manual 2",
            lifeSupport: "Life Support Manual 1",
            override: "Override Manual 1"
        };
    }

    function applyAstronautPanelTitles(conf) {
        if (!isAstronautMode) return;

        const aliases = conf && conf.panelAliases ? conf.panelAliases : null;
        if (!aliases) return;

        const map = [
            { key: "alpha", moduleId: "module-wiring-alpha" },
            { key: "beta", moduleId: "module-wiring-beta" },
            { key: "gamma", moduleId: "module-wiring-gamma" },
            { key: "cosmic1", moduleId: "module-cosmic-1" },
            { key: "cosmic2", moduleId: "module-cosmic-2" },
            { key: "thruster1", moduleId: "module-thruster-1" },
            { key: "thruster2", moduleId: "module-thruster-2" },
            { key: "freq1", moduleId: "module-frequency-1" },
            { key: "freq2", moduleId: "module-frequency-2" },
            { key: "lifeSupport", moduleId: "module-life-support" },
            { key: "override", moduleId: "module-override" },
            { key: "dummy", moduleId: "module-dummy" }
        ];

        map.forEach((item) => {
            const card = $(item.moduleId);
            if (!card) return;
            const h3 = card.querySelector("h3");
            if (!h3) return;
            const a = aliases[item.key];
            if (!a) return;

            // Never show "wiring", "cosmic", etc. on the astronaut side.
            // Even the AUX monitor becomes a "Panel #### (AUX)".
            h3.textContent = a.astronautTitle;
        });
    }


    function populateWireColorSelects() {
        const selects = document.querySelectorAll(".wire-color-select");
        selects.forEach((sel) => {
            sel.innerHTML = "";
            COLOR_OPTIONS.forEach((c) => {
                const opt = document.createElement("option");
                opt.value = c;
                opt.textContent = c || "—";
                sel.appendChild(opt);
            });
        });
    }

    function updateWireColorControls(baseId) {
        const countInput = $(baseId + "WireCount");
        if (!countInput) return;

        const card = countInput.closest(".setup-card");
        if (!card) return;

        const list = card.querySelector(".wire-color-list");
        const autoCheckbox = $(baseId + "AutoColors");

        if (!list || !autoCheckbox) return;

        if (autoCheckbox.checked) {
            list.classList.add("is-auto");
        } else {
            list.classList.remove("is-auto");
        }
    }

    function initWireAutoColorControls() {
        ["alpha", "beta", "gamma"].forEach((baseId) => {
            const autoCheckbox = $(baseId + "AutoColors");
            if (!autoCheckbox) return;

            updateWireColorControls(baseId);

            autoCheckbox.addEventListener("change", function () {
    updateWireColorControls(baseId);
    // When switching auto-colors ON, immediately roll a fresh random set
    if (autoCheckbox.checked) {
        const countInput = $(baseId + "WireCount");
        const c = clampWireCount(countInput ? countInput.value : 3);
        ensureAutoWireColors(baseId, c, true);
    }
});

// Re-randomize immediately when the wire count changes (auto mode only)
const countInput = $(baseId + "WireCount");
if (countInput) {
    const onCountChange = function () {
        const c = clampWireCount(countInput.value);
        countInput.value = c.toString();
        if (autoCheckbox.checked) {
            ensureAutoWireColors(baseId, c, true);
        }
    };
    countInput.addEventListener("input", onCountChange);
    countInput.addEventListener("change", onCountChange);
}
        });
    }


    
    // -------------------------
    // Manual instructions toggle helpers
    // -------------------------
    function updateManualInstructionsUI(prefix) {
        const cb = $(prefix + "Manual");
        if (!cb) return;

        const textarea = $(prefix + "Instructions");
        const wrapper = textarea ? textarea.closest("label") : null;
        if (!wrapper) return;

        if (cb.checked) {
            wrapper.classList.remove("hidden");
        } else {
            wrapper.classList.add("hidden");
        }
    }

    function initManualInstructionToggles() {
        const prefixes = [
            "alpha",
            "beta",
            "gamma",
            "cosmic1",
            "cosmic2",
            "thruster1",
            "thruster2",
            "freq1",
            "freq2",
            "ls",
            "override"
        ];

        prefixes.forEach((p) => {
            const cb = $(p + "Manual");
            if (!cb) return;
            updateManualInstructionsUI(p);
            cb.addEventListener("change", () => updateManualInstructionsUI(p));
        });
    }

function populateSymbolSelects() {
        const selects = document.querySelectorAll(".symbol-select");
        selects.forEach((sel) => {
            sel.innerHTML = "";
            const emptyOpt = document.createElement("option");
            emptyOpt.value = "";
            emptyOpt.textContent = "—";
            sel.appendChild(emptyOpt);
            COSMIC_SYMBOLS.forEach((s) => {
                const opt = document.createElement("option");
                opt.value = s.id;
                opt.textContent = s.glyph ? s.glyph + " " + s.label : s.label;
                sel.appendChild(opt);
            });
        });
    }

// -------------------------
// Automatic manual text helpers
// -------------------------

function ordinal(n) {
    const map = ["first", "second", "third", "fourth", "fifth", "sixth"];
    return map[n - 1] || (n + "th");
}

// -------------------------
// Wire color auto-randomization helpers
// -------------------------
function clampWireCount(n) {
    const v = parseInt(n, 10);
    if (isNaN(v)) return 3;
    return Math.min(6, Math.max(3, v));
}

function getWirePalette() {
    return COLOR_OPTIONS.filter((c) => c);
}

function randomWireColors(count) {
    const palette = getWirePalette();
    const colors = [];
    for (let i = 0; i < count; i++) {
        colors.push(palette[Math.floor(Math.random() * palette.length)]);
    }
    return colors;
}

function applyWireColorsToSelects(baseId, colors, count) {
    for (let i = 1; i <= 6; i++) {
        const sel = $(baseId + "WireColor" + i);
        if (!sel) continue;
        if (i <= count) {
            sel.value = colors[i - 1] || "";
        } else {
            sel.value = "";
        }
    }
}

// Ensures auto-colors exist in the hidden selects so the "random" choice is stable
// until we explicitly re-randomize (e.g., when the wire count changes).
function ensureAutoWireColors(baseId, count, forceReroll) {
    const c = clampWireCount(count);
    let existing = [];
    for (let i = 1; i <= c; i++) {
        const sel = $(baseId + "WireColor" + i);
        existing.push(sel ? sel.value || "" : "");
    }

    const hasAll = existing.every((v) => v);
    if (!forceReroll && hasAll) return existing;

    const rolled = randomWireColors(c);
    applyWireColorsToSelects(baseId, rolled, c);
    return rolled;
}

function readWireColorsFromSelects(baseId) {
    const out = [];
    for (let i = 1; i <= 6; i++) {
        const sel = $(baseId + "WireColor" + i);
        out.push(sel ? sel.value || "" : "");
    }
    return out;
}


// NOTE: kept for future flexibility, but not used in the tighter logic now.
function describeColorList(colors, count) {
    const used = colors.slice(0, count).filter(c => c);
    if (used.length === 0) return "unknown colors";
    if (used.length === 1) return used[0].toLowerCase() + " only";

    const lower = used.map(c => c.toLowerCase());
    if (lower.length === 2) {
        return lower[0] + " and " + lower[1];
    }
    return lower.slice(0, -1).join(", ") + " and " + lower[lower.length - 1];
}

function generateWiringAutoInstructions(panelTitle, wiringConf) {
    const count = wiringConf.wireCount || 0;
    const colors = wiringConf.colors || [];
    let solutionIndices = [];

    if (Array.isArray(wiringConf.solution) && wiringConf.solution.length) {
        solutionIndices = wiringConf.solution.slice();
    } else if (wiringConf.solutionSet instanceof Set && wiringConf.solutionSet.size) {
        solutionIndices = Array.from(wiringConf.solutionSet);
    }

    if (!count || !solutionIndices.length) {
        return (
            "On " +
            panelTitle +
            ", Mission Control must decide which wire(s) to cut. Do not cut anything until they give a specific wire number."
        );
    }

    solutionIndices.sort((a, b) => a - b);

    // Helper to build "first, third and fifth" style string
    function positionsText(indices) {
        const words = indices.map(ordinal);
        if (words.length === 1) return words[0];
        if (words.length === 2) return words[0] + " and " + words[1];
        return words.slice(0, -1).join(", ") + " and " + words[words.length - 1];
    }

    if (solutionIndices.length === 1) {
        const idx = solutionIndices[0];
        const ord = ordinal(idx);
        const color = (colors[idx - 1] || "").toLowerCase();

        if (color) {
            return (
                "On " +
                panelTitle +
                ", cut the " +
                ord +
                " wire from the top (the " +
                color +
                " wire). Do not cut any other wires."
            );
        } else {
            return (
                "On " +
                panelTitle +
                ", cut the " +
                ord +
                " wire from the top. Do not cut any other wires."
            );
        }
    }

    // Multiple correct wires – list positions clearly
    const posText = positionsText(solutionIndices);
    return (
        "On " +
        panelTitle +
        ", cut the " +
        posText +
        " wires from the top. Leave all other wires untouched."
    );
}

function generateCosmicAutoInstructions(cosmicTitle, patternIds) {
    if (!patternIds || !patternIds.length) {
        return (
            "On " +
            cosmicTitle +
            ", wait for Mission Control to specify which symbols to press. Ignore all symbols until you are told an exact sequence."
        );
    }

    const glyphs = patternIds.map(id => {
        const meta = COSMIC_SYMBOLS.find(s => s.id === id);
        return meta ? meta.glyph : "?";
    });

    if (glyphs.length === 1) {
        return (
            "On " +
            cosmicTitle +
            ", press the single active symbol " +
            glyphs[0] +
            " once, then stop."
        );
    }

    const sequence = glyphs.join(" → ");

    return (
        "On " +
        cosmicTitle +
        ", press the active symbols from left to right in this exact order: " +
        sequence +
        ". Ignore any extra symbols that are not part of this sequence."
    );
}

function generateThrusterAutoInstructions(thrusterTitle, target) {
    const t = parseInt(target, 10);
    if (isNaN(t)) {
        return (
            "On " +
            thrusterTitle +
            ", adjust the slider slowly until Mission Control confirms the correct thrust value, then lock it in."
        );
    }

    return (
        "On " +
        thrusterTitle +
        ", move the slider until the readout shows exactly " +
        t +
        "%. Lock it in at that value. If it is even 1% off, adjust and lock again."
    );
}

function generateFrequencyAutoInstructions(freqTitle, ch1, ch2, ch3) {
    const hasAny = (ch1 && ch1.trim()) || (ch2 && ch2.trim()) || (ch3 && ch3.trim());
    if (!hasAny) {
        return (
            "In " +
            freqTitle +
            ", tune each channel to match the target values given by Mission Control. All channels must match exactly."
        );
    }

    const parts = [];
    if (ch1 && ch1.trim()) parts.push("CH1 = " + ch1.trim());
    if (ch2 && ch2.trim()) parts.push("CH2 = " + ch2.trim());
    if (ch3 && ch3.trim()) parts.push("CH3 = " + ch3.trim());

    return (
        "In " +
        freqTitle +
        ", set the channels to these exact values: " +
        parts.join(", ") +
        ". If any channel is off, the bank is not aligned."
    );
}

function generateLifeSupportAutoInstructions(o2, co2, temp, mode) {
    const o2Text = "O₂ " + (o2 ? "ON" : "OFF");
    const co2Text = "CO₂ scrubbers " + (co2 ? "ON" : "OFF");
    const tempText = "Thermal Control " + (temp ? "ON" : "OFF");

    return (
        "On Life Support Control (E-5), match this exact configuration: " +
        o2Text +
        ", " +
        co2Text +
        ", " +
        tempText +
        ", Mode = \"" +
        mode +
        "\". Once all switches and the mode match, life support is considered correct."
    );
}

function generateOverrideAutoInstructions(code) {
    if (!code) {
        return (
            "Once all other modules are stable, have the astronaut stand by at the Final Override Keypad (F-0). " +
            "Mission Control will provide a 4-digit code. The astronaut must enter the code and press ENTER without guessing."
        );
    }

    const digits = code.split("");
    const first = digits[0];
    const last = digits[digits.length - 1];

    return (
        "Final Override is armed with a 4-digit code. Confirm that the first digit is " +
        first +
        " and the last digit is " +
        last +
        ". Then have the astronaut enter \"" +
        code +
        "\" from left to right and press ENTER. " +
        "If the keypad rejects it, press CLEAR and re-enter the same code carefully."
    );
}


function readFacilitatorConfig() {
        const minutesInput = $("missionMinutes");
        let minutes = parseInt(minutesInput.value, 10);
        if (isNaN(minutes) || minutes < 1) minutes = 15;
        if (minutes > 60) minutes = 60;
        minutesInput.value = minutes.toString();

        const conf = {
            missionMinutes: minutes,
            wiring: {
                alpha: {},
                beta: {},
                gamma: {}
            },
            cosmic: {
                c1: {},
                c2: {}
            },
            thrusters: {
                t1: {},
                t2: {}
            },
            frequencies: {
                f1: {},
                f2: {}
            },
            lifeSupport: {},
            override: {},
            manuals: {}
        };
        // === Panel alias + manual title maps (Astronaut Console + Manuals) ===
        function randPanelNumber() {
        return Math.floor(1000 + Math.random() * 9000); // 1000–9999
        }

        function buildPanelAliases() {
        // These suffixes match your current module codes (A-1, A-2, etc.)
        const suffix = {
            alpha: "(A-1)",
            beta: "(A-2)",
            gamma: "(A-3)",
            cosmic1: "(B-1)",
            cosmic2: "(B-2)",
            thruster1: "(C-1)",
            thruster2: "(C-2)",
            freq1: "(D-1)",
            freq2: "(D-2)",
            lifeSupport: "(E-5)",
            override: "(F-0)"
        };

        const keys = Object.keys(suffix);
        const aliases = {};
        keys.forEach((k) => {
            aliases[k] = `Panel ${randPanelNumber()} ${suffix[k]}`;
        });

        return aliases;
        }

        function buildManualTitles() {
        // Titles you want printed in the generated manuals (h2 headers)
        return {
            alpha: "Wiring Manual 1",
            beta: "Wiring Manual 2",
            gamma: "Wiring Manual 3",
            cosmic1: "Cosmic Manual 1",
            cosmic2: "Cosmic Manual 2",
            thruster1: "Thruster Manual 1",
            thruster2: "Thruster Manual 2",
            freq1: "Frequency Manual 1",
            freq2: "Frequency Manual 2",
            lifeSupport: "Life Support Manual 1",
            override: "Override Manual 1"
        };
        }

        // Astronaut-facing aliases + simplified manual section titles (serialized into mission link)
        conf.panelAliases = generatePanelAliases();
        conf.manualTitles = generateManualTitles();


        function readWiring(prefixKey, humanKey) {
            const baseId = humanKey;
            const countEl = $(baseId + "WireCount");
            const count = Math.min(
                6,
                Math.max(3, parseInt(countEl.value || "3", 10))
            );
            countEl.value = count.toString();

            // Determine whether to auto-populate wire colors
            const autoColorsCheckbox = $(baseId + "AutoColors");
            const useAutoColors = autoColorsCheckbox ? autoColorsCheckbox.checked : true;

            let colors = [];

            if (useAutoColors) {
                // IMPORTANT: Do NOT randomize here.
                // Auto colors should remain stable and only re-roll when the wire count changes
                // (handled by ensureAutoWireColors() in the wire-count listeners).
                colors = ensureAutoWireColors(baseId, count, false);

                // Keep the (hidden) selects in sync so if the facilitator unchecks "Auto-populate"
                // they’ll see the current randomized colors.
                for (let i = 1; i <= 6; i++) {
                    const sel = $(baseId + "WireColor" + i);
                    if (!sel) continue;
                    sel.value = i <= count ? (colors[i - 1] || "") : "";
                }
            } else {
                // Manual mode: read exactly what the facilitator selected
                colors = readWireColorsFromSelects(baseId).slice(0, count);
            }

            // Safety: guarantee the saved list matches the configured wire count
            colors = colors.slice(0, count);


            const solutionText = $(baseId + "Solution").value || "";
            const solutionSet = parseWireSolution(solutionText);
            const solutionArray = Array.from(solutionSet);

            conf.wiring[prefixKey] = {
                key: prefixKey,
                label: humanKey,
                wireCount: count,
                colors: colors,
                solutionText: solutionText,
                solutionSet: solutionSet,
                solution: solutionArray
            };

            const wiringTitle =
                "Wiring Panel " +
                humanKey.charAt(0).toUpperCase() +
                humanKey.slice(1) +
                " (" +
                (humanKey === "alpha"
                    ? "A-1"
                    : humanKey === "beta"
                    ? "A-2"
                    : "A-3") +
                ")";

            const wiringQuestion = $((humanKey + "Question")).value || "";
            const wiringAnswer = $((humanKey + "Answer")).value || "";
            const wiringManual = $(humanKey + "Manual") ? $(humanKey + "Manual").checked : false;
            let wiringInstructions = wiringManual ? ($((humanKey + "Instructions")).value || "") : "";

            // Auto instructions are the default. Manual text is only used when "Manual Instructions" is checked.
            if (!wiringInstructions) {
                wiringInstructions = generateWiringAutoInstructions(
                    wiringTitle,
                    conf.wiring[prefixKey]
                );
            }

            conf.manuals[humanKey] = {
                title: (conf.manualTitles && conf.manualTitles[humanKey]) ? conf.manualTitles[humanKey] : wiringTitle,
                question: wiringQuestion,
                answer: wiringAnswer,
                instructions: wiringInstructions
            };
        }

        readWiring("alpha", "alpha");
        readWiring("beta", "beta");
        readWiring("gamma", "gamma");

        function readCosmic(key, idx) {
            const prefix = "cosmic" + idx;
            const picks = [
                $(prefix + "Symbol1").value || "",
                $(prefix + "Symbol2").value || "",
                $(prefix + "Symbol3").value || "",
                $(prefix + "Symbol4").value || ""
            ].filter(Boolean);

            conf.cosmic[key] = {
                key: key,
                label: idx === 1 ? "Array I (B-1)" : "Array II (B-2)",
                pattern: picks
            };

            const cosmicTitle =
                "Cosmic Symbols " +
                (idx === 1 ? "Array I (B-1)" : "Array II (B-2)");
            const cosmicQuestion = $((prefix + "Question")).value || "";
            const cosmicAnswer = $((prefix + "Answer")).value || "";
            const cosmicManual = $(prefix + "Manual") ? $(prefix + "Manual").checked : false;
            let cosmicInstructions = cosmicManual ? ($((prefix + "Instructions")).value || "") : "";

            if (!cosmicInstructions) {
                cosmicInstructions = generateCosmicAutoInstructions(cosmicTitle, picks);
            }

            conf.manuals[prefix] = {
                title: (conf.manualTitles && conf.manualTitles[prefix]) ? conf.manualTitles[prefix] : cosmicTitle,
                question: cosmicQuestion,
                answer: cosmicAnswer,
                instructions: cosmicInstructions
            };
        }

        readCosmic("c1", 1);
        readCosmic("c2", 2);

        function readThruster(key, idx) {
            const id = "thruster" + idx;
            let target = parseInt($(id + "Target").value || "50", 10);
            if (isNaN(target) || target < 0) target = 0;
            if (target > 100) target = 100;
            $(id + "Target").value = target.toString();

            conf.thrusters[key] = { key: key, target: target };

            const thrusterTitle =
                "Thruster Calibration Port " +
                (idx === 1 ? "I (C-1)" : "II (C-2)");
            const thrusterQuestion = $((id + "Question")).value || "";
            const thrusterAnswer = $((id + "Answer")).value || "";
            const thrusterManual = $(id + "Manual") ? $(id + "Manual").checked : false;
            let thrusterInstructions = thrusterManual ? ($((id + "Instructions")).value || "") : "";

            if (!thrusterInstructions) {
                thrusterInstructions = generateThrusterAutoInstructions(thrusterTitle, target);
            }

            conf.manuals[id] = {
                title: (conf.manualTitles && conf.manualTitles[id]) ? conf.manualTitles[id] : thrusterTitle,
                question: thrusterQuestion,
                answer: thrusterAnswer,
                instructions: thrusterInstructions
            };
        }

        readThruster("t1", 1);
        readThruster("t2", 2);

        function readFreq(key, idx) {
            const prefix = "freq" + idx;
            const ch1 = $(prefix + "Ch1").value || "";
            const ch2 = $(prefix + "Ch2").value || "";
            const ch3 = $(prefix + "Ch3").value || "";

            conf.frequencies[key] = { key: key, ch1: ch1, ch2: ch2, ch3: ch3 };

            const freqTitle =
                "Frequency Alignment Bank " +
                (idx === 1 ? "I (D-1)" : "II (D-2)");
            const freqQuestion = $((prefix + "Question")).value || "";
            const freqAnswer = $((prefix + "Answer")).value || "";
            const freqManual = $(prefix + "Manual") ? $(prefix + "Manual").checked : false;
            let freqInstructions = freqManual ? ($((prefix + "Instructions")).value || "") : "";

            if (!freqInstructions) {
                freqInstructions = generateFrequencyAutoInstructions(
                    freqTitle,
                    ch1,
                    ch2,
                    ch3
                );
            }

            conf.manuals[prefix] = {
                title: (conf.manualTitles && conf.manualTitles[prefix]) ? conf.manualTitles[prefix] : freqTitle,
                question: freqQuestion,
                answer: freqAnswer,
                instructions: freqInstructions
            };
        }

        readFreq("f1", 1);
        readFreq("f2", 2);

        const o2 = $("lsO2").checked;
        const co2 = $("lsCO2").checked;
        const temp = $("lsTemp").checked;
        const mode = $("lsMode").value || "Active";

        conf.lifeSupport = { o2: o2, co2: co2, temp: temp, mode: mode };

        const lsQuestion = $("lsQuestion").value || "";
        const lsAnswer = $("lsAnswer").value || "";
        const lsManual = $("lsManual") ? $("lsManual").checked : false;
        let lsInstructions = lsManual ? ($("lsInstructions").value || "") : "";

        if (!lsInstructions) {
            lsInstructions = generateLifeSupportAutoInstructions(o2, co2, temp, mode);
        }

        conf.manuals["lifeSupport"] = {
            title: (conf.manualTitles && conf.manualTitles["lifeSupport"]) ? conf.manualTitles["lifeSupport"] : "Life Support Control (E-5)",
            question: lsQuestion,
            answer: lsAnswer,
            instructions: lsInstructions
        };

        const code = $("overrideCode").value || "";

        conf.override = { code: code };

        const ovQuestion = $("overrideQuestion").value || "";
        const ovAnswer = $("overrideAnswer").value || "";
        const ovManual = $("overrideManual") ? $("overrideManual").checked : false;
        let ovInstructions = ovManual ? ($("overrideInstructions").value || "") : "";

        if (!ovInstructions) {
            ovInstructions = generateOverrideAutoInstructions(code);
        }

        conf.manuals["override"] = {
            title: (conf.manualTitles && conf.manualTitles["override"]) ? conf.manualTitles["override"] : "Final Override Keypad (F-0)",
            question: ovQuestion,
            answer: ovAnswer,
            instructions: ovInstructions
        };
        // Create per-mission alias names + manual section titles
        conf.panelAliases = buildPanelAliases();
        conf.manualTitles = buildManualTitles();

        return conf;
    }

    function applyConfigToState(conf) {
        function toSolutionSet(wiringConf) {
            if (!wiringConf) return new Set();
            if (wiringConf.solution instanceof Set) return wiringConf.solution;
            if (Array.isArray(wiringConf.solution)) return new Set(wiringConf.solution);
            if (wiringConf.solutionSet instanceof Set) return wiringConf.solutionSet;
            if (Array.isArray(wiringConf.solutionSet)) return new Set(wiringConf.solutionSet);
            return new Set();
        }

        state.wiring.alpha.wireCount = conf.wiring.alpha.wireCount;
        state.wiring.alpha.colors = conf.wiring.alpha.colors.slice();
        state.wiring.alpha.solution = toSolutionSet(conf.wiring.alpha);

        state.wiring.beta.wireCount = conf.wiring.beta.wireCount;
        state.wiring.beta.colors = conf.wiring.beta.colors.slice();
        state.wiring.beta.solution = toSolutionSet(conf.wiring.beta);

        state.wiring.gamma.wireCount = conf.wiring.gamma.wireCount;
        state.wiring.gamma.colors = conf.wiring.gamma.colors.slice();
        state.wiring.gamma.solution = toSolutionSet(conf.wiring.gamma);

        state.cosmic.c1.pattern = conf.cosmic.c1.pattern.slice();
        state.cosmic.c2.pattern = conf.cosmic.c2.pattern.slice();

        state.thrusters.t1.target = conf.thrusters.t1.target;
        state.thrusters.t2.target = conf.thrusters.t2.target;

        state.frequencies.f1 = { ...conf.frequencies.f1 };
        state.frequencies.f2 = { ...conf.frequencies.f2 };

        state.lifeSupport = { ...conf.lifeSupport };

        state.overrideCode = conf.override.code || "";

        timeRemaining = conf.missionMinutes * 60;
        updateTimerDisplay();
        // Update astronaut-facing panel titles (uses stable aliases inside the mission config)
        applyAstronautPanelTitles(conf);
    }

    function buildWireModule(containerId, moduleKey) {
        const container = $(containerId);
        container.innerHTML = "";
        const moduleState = state.wiring[moduleKey];
        const count = moduleState.wireCount;
        for (let i = 1; i <= count; i++) {
            const wireDiv = document.createElement("div");
            wireDiv.className = "wire";
            wireDiv.dataset.index = String(i);

            const labelSpan = document.createElement("span");
            labelSpan.className = "wire-label";
            const color = moduleState.colors[i - 1] || "Unknown";
            labelSpan.textContent = "Wire " + i;

            const pill = document.createElement("span");
            pill.className = "wire-color-pill";

            const lower = color.toLowerCase();
            if (lower === "red") pill.style.background = "#f97373";
            else if (lower === "blue") pill.style.background = "#60a5fa";
            else if (lower === "green") pill.style.background = "#4ade80";
            else if (lower === "yellow") pill.style.background = "#facc15";
            else if (lower === "white") pill.style.background = "#f9fafb";
            else if (lower === "grey") pill.style.background = "#4b5563";
            else if (lower === "orange") pill.style.background = "#fb923c";
            else if (lower === "purple") pill.style.background = "#a855f7";

            wireDiv.appendChild(labelSpan);
            wireDiv.appendChild(pill);

            wireDiv.addEventListener("click", function () {
                if (wireDiv.classList.contains("cut") || missionLocked === false) {
                    // astronaut can still interact pre-mayday, but puzzle only "counts" logically.
                }
                if (wireDiv.classList.contains("cut")) return;
                wireDiv.classList.add("cut");
                const idx = parseInt(wireDiv.dataset.index || "0", 10);
                const solutionSet = moduleState.solution;
                const statusEl =
                    moduleKey === "alpha"
                        ? $("alphaStatus")
                        : moduleKey === "beta"
                        ? $("betaStatus")
                        : $("gammaStatus");

                if (solutionSet.size === 0) {
                    statusEl.textContent =
                        "No solution configured. This cut is treated as neutral.";
                    statusEl.classList.remove("success", "fail");
                    return;
                }

                if (solutionSet.has(idx)) {
                    wireDiv.classList.add("wire-success");
                    statusEl.textContent = "Correct wire cut.";
                    statusEl.classList.remove("fail");
                    statusEl.classList.add("success");
                } else {
                    wireDiv.classList.add("wire-fail");
                    statusEl.textContent = "Incorrect wire!";
                    statusEl.classList.remove("success");
                    statusEl.classList.add("fail");
                }
            });

            container.appendChild(wireDiv);
        }
    }

    function buildCosmicDisplay(displayId, moduleKey) {
        const container = $(displayId);
        container.innerHTML = "";
        const moduleState = state.cosmic[moduleKey];
        const pattern = moduleState.pattern;
        if (!pattern || pattern.length === 0) {
            container.textContent = "No pattern configured.";
            return;
        }

        const statusEl =
            moduleKey === "c1" ? $("cosmic1Status") : $("cosmic2Status");

        let currentSequence = [];

        function resetSequence() {
            currentSequence = [];
            const chips = container.querySelectorAll(".symbol-chip");
            chips.forEach((c) => c.classList.remove("selected"));
            statusEl.textContent = "Awaiting sequence…";
            statusEl.classList.remove("success", "fail");
        }

        const displayOrder = shuffleArray(pattern);

        displayOrder.forEach((symbolId) => {
            const meta = COSMIC_SYMBOLS.find((s) => s.id === symbolId);
            const chip = document.createElement("div");
            chip.className = "symbol-chip";
            chip.dataset.id = symbolId;

            const icon = document.createElement("span");
            icon.className = "symbol-glyph";
            icon.textContent = meta && meta.glyph ? meta.glyph : "◎";

            // Only append the glyph, no name
            chip.appendChild(icon);

            chip.addEventListener("click", function () {
                chip.classList.add("selected");
                currentSequence.push(symbolId);
                if (currentSequence.length === pattern.length) {
                    let match = true;
                    for (let i = 0; i < pattern.length; i++) {
                        if (pattern[i] !== currentSequence[i]) {
                            match = false;
                            break;
                        }
                    }
                    if (match) {
                        statusEl.textContent = "Correct symbol sequence.";
                        statusEl.classList.remove("fail");
                        statusEl.classList.add("success");
                    } else {
                        statusEl.textContent = "Incorrect sequence.";
                        statusEl.classList.remove("success");
                        statusEl.classList.add("fail");
                    }
                }
            });

            container.appendChild(chip);
        });

        if (moduleKey === "c1") {
            $("cosmic1Reset").onclick = resetSequence;
        } else {
            $("cosmic2Reset").onclick = resetSequence;
        }
    }

    function initThrusters() {
        const t1Slider = $("thruster1Slider");
        const t1Value = $("thruster1Value");
        const t2Slider = $("thruster2Slider");
        const t2Value = $("thruster2Value");

        t1Slider.addEventListener("input", () => {
            t1Value.textContent = t1Slider.value + "%";
        });

        t2Slider.addEventListener("input", () => {
            t2Value.textContent = t2Slider.value + "%";
        });

        $("thruster1Lock").addEventListener("click", () => {
            const target = state.thrusters.t1.target;
            const current = parseInt(t1Slider.value || "0", 10);
            const status = $("thruster1Status");
            if (current === target) {
                status.textContent = "Thruster 1 calibrated.";
                status.classList.remove("fail");
                status.classList.add("success");
            } else {
                status.textContent = "Calibration mismatch.";
                status.classList.remove("success");
                status.classList.add("fail");
            }
        });

        $("thruster2Lock").addEventListener("click", () => {
            const target = state.thrusters.t2.target;
            const current = parseInt(t2Slider.value || "0", 10);
            const status = $("thruster2Status");
            if (current === target) {
                status.textContent = "Thruster 2 calibrated.";
                status.classList.remove("fail");
                status.classList.add("success");
            } else {
                status.textContent = "Calibration mismatch.";
                status.classList.remove("success");
                status.classList.add("fail");
            }
        });
    }

    function initFrequency() {
        $("freq1Align").addEventListener("click", () => {
            const conf = state.frequencies.f1;
            const v1 = $("freq1Input1").value || "";
            const v2 = $("freq1Input2").value || "";
            const v3 = $("freq1Input3").value || "";
            const status = $("freq1Status");

            if (!conf.ch1 && !conf.ch2 && !conf.ch3) {
                status.textContent =
                    "No target frequencies configured. This bank is neutral.";
                status.classList.remove("success", "fail");
                return;
            }

            if (v1 === conf.ch1 && v2 === conf.ch2 && v3 === conf.ch3) {
                status.textContent = "Frequency bank aligned.";
                status.classList.remove("fail");
                status.classList.add("success");
            } else {
                status.textContent = "Frequency mismatch.";
                status.classList.remove("success");
                status.classList.add("fail");
            }
        });

        $("freq2Align").addEventListener("click", () => {
            const conf = state.frequencies.f2;
            const v1 = $("freq2Input1").value || "";
            const v2 = $("freq2Input2").value || "";
            const v3 = $("freq2Input3").value || "";
            const status = $("freq2Status");

            if (!conf.ch1 && !conf.ch2 && !conf.ch3) {
                status.textContent =
                    "No target frequencies configured. This bank is neutral.";
                status.classList.remove("success", "fail");
                return;
            }

            if (v1 === conf.ch1 && v2 === conf.ch2 && v3 === conf.ch3) {
                status.textContent = "Frequency bank aligned.";
                status.classList.remove("fail");
                status.classList.add("success");
            } else {
                status.textContent = "Frequency mismatch.";
                status.classList.remove("success");
                status.classList.add("fail");
            }
        });
    }

    function initLifeSupport() {
        $("lsApply").addEventListener("click", () => {
            const o2 = $("lsO2Toggle").checked;
            const co2 = $("lsCO2Toggle").checked;
            const temp = $("lsTempToggle").checked;
            const mode = $("lsModeSelect").value || "Active";
            const target = state.lifeSupport;
            const status = $("lsStatus");

            if (
                !("o2" in target) &&
                !("co2" in target) &&
                !("temp" in target)
            ) {
                status.textContent =
                    "No life support configuration set. Panel is neutral.";
                status.classList.remove("success", "fail");
                return;
            }

            if (
                o2 === target.o2 &&
                co2 === target.co2 &&
                temp === target.temp &&
                mode === target.mode
            ) {
                status.textContent = "Life support stabilized.";
                status.classList.remove("fail");
                status.classList.add("success");
            } else {
                status.textContent = "Life support configuration incorrect.";
                status.classList.remove("success");
                status.classList.add("fail");
            }
        });
    }

    function initOverride() {
        const display = $("overrideDisplay");
        const status = $("overrideStatus");

        function render() {
            if (!overrideBuffer) {
                display.textContent = "----";
            } else {
                display.textContent = overrideBuffer
                    .split("")
                    .map((c) => c)
                    .join("");
            }
        }

        document
            .querySelectorAll(".keypad-btn")
            .forEach((btn) =>
                btn.addEventListener("click", () => {
                    const key = btn.dataset.key || "";
                    if (key === "clear") {
                        overrideBuffer = "";
                        status.textContent = "Awaiting override…";
                        status.classList.remove("success", "fail");
                        render();
                        return;
                    }
                    if (key === "enter") {
                        const code = state.overrideCode || "";
                        if (!code) {
                            status.textContent =
                                "No override code configured. Keypad is neutral.";
                            status.classList.remove("success", "fail");
                            return;
                        }
                        if (overrideBuffer === code) {
                            status.textContent = "Override accepted.";
                            status.classList.remove("fail");
                            status.classList.add("success");
                        } else {
                            status.textContent = "Override rejected.";
                            status.classList.remove("success");
                            status.classList.add("fail");
                        }
                        return;
                    }
                    if (overrideBuffer.length >= 4) return;
                    overrideBuffer += key;
                    render();
                })
            );

        render();
    }

    function initDummyTelemetry() {
        const telemetry = $("dummyTelemetry");
        if (!telemetry) return;

        function randomInt(min, max) {
            return Math.floor(Math.random() * (max - min + 1)) + min;
        }

        function update() {
            const o2 = randomInt(94, 100);
            const thr1 = randomInt(0, 99);
            const thr2 = randomInt(0, 99);
            const thr3 = randomInt(0, 99);
            const f1 = randomInt(100, 999);
            const f2 = randomInt(100, 999);
            const f3 = randomInt(100, 999);
            const lines = [
                "SYS-CHK: OK",
                "O₂ LVL: " + o2 + "%",
                "CO₂ SCRUB: NOMINAL",
                "THR: " + thr1 + "% / " + thr2 + "% / " + thr3 + "%",
                "FREQ: " + f1 + " / " + f2 + " / " + f3,
                "AUX: " + randomInt(10, 99) + "% LOAD"
            ];
            telemetry.innerHTML = lines.join("<br/>");
        }

        update();
        setInterval(update, 2000);
    }

    function escapeHtml(text) {
        if (!text) return "";
        return text
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
    }

    function buildManualHTML(conf) {
        const sections = [];
        const answers = {};

        Object.keys(conf.manuals).forEach((key) => {
            const meta = conf.manuals[key];
            const title = meta.title || key;
            const q = meta.question || "";
            const a = meta.answer || "";
            const instr = meta.instructions || "";
            const safeKey = key.replace(/[^a-zA-Z0-9_]/g, "_");

            if (a) {
                answers[safeKey] = a;
            }

            const gated = q && a;

            const sectionHtml = `
<section class="module-section">
  <h2>${escapeHtml(title)}</h2>
  ${
      gated
          ? `<div class="manual-question">
      <p><strong>Question for Mission Control:</strong> ${escapeHtml(q)}</p>
      <div class="question-input-row">
        <input type="text" id="q_${safeKey}" placeholder="Answer to unlock instructions" />
        <button class="answer-btn" data-key="${safeKey}">Submit</button>
      </div>
      <p id="err_${safeKey}" class="error-text"></p>
    </div>
    <div id="instr_${safeKey}" class="instructions hidden">
      ${instr ? escapeHtml(instr) : "<em>No instructions provided.</em>"}
    </div>`
          : `<div class="instructions">
      ${instr ? escapeHtml(instr) : "<em>No instructions provided.</em>"}
    </div>`
  }
</section>`;

            sections.push(sectionHtml);
        });

        const answersJson = JSON.stringify(answers);

        const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Mission Manuals</title>
  <style>
    body{font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#020617;color:#e5e7eb;padding:1.5rem;}
    h1{font-size:1.5rem;margin-bottom:0.5rem;}
    h2{font-size:1rem;margin-bottom:0.25rem;color:#e5e7eb;}
    p{font-size:0.85rem;line-height:1.4;}
    section.module-section{border-radius:10px;background:#020617;border:1px solid rgba(148,163,184,0.5);padding:0.75rem 0.85rem;margin-bottom:0.75rem;box-shadow:0 10px 30px rgba(15,23,42,0.85);}
    header.manual-header{margin-bottom:1rem;border-bottom:1px solid rgba(148,163,184,0.5);padding-bottom:0.6rem;}
    header.manual-header p{color:#9ca3af;font-size:0.8rem;}
    .manual-question{margin-bottom:0.4rem;}
    .question-input-row{display:flex;gap:0.4rem;margin-top:0.25rem;margin-bottom:0.2rem;}
    input[type=text]{flex:1;border-radius:999px;border:1px solid rgba(148,163,184,0.8);background:#020617;color:#e5e7eb;padding:0.25rem 0.5rem;font-size:0.8rem;outline:none;}
    input[type=text]:focus{border-color:rgba(56,189,248,0.9);box-shadow:0 0 0 1px rgba(56,189,248,0.7);}
    button{border-radius:999px;border:1px solid rgba(56,189,248,0.9);background:radial-gradient(circle at top left,rgba(56,189,248,0.28),#020617);color:#e5e7eb;padding:0.25rem 0.65rem;font-size:0.78rem;cursor:pointer;}
    button:hover{background:radial-gradient(circle at top left,rgba(56,189,248,0.35),#020617);}
    .error-text{color:#fecaca;font-size:0.78rem;min-height:1em;}
    .instructions{border-radius:8px;background:#020617;border:1px solid rgba(148,163,184,0.6);padding:0.45rem 0.5rem;font-size:0.82rem;white-space:pre-wrap;}
    .instructions.hidden{display:none;}
    .meta-line{font-size:0.75rem;color:#9ca3af;margin-top:0.2rem;}
  </style>
</head>
<body>
  <header class="manual-header">
    <h1>Mission Manuals</h1>
    <p>Use these instructions to guide the astronaut. Answer gating questions where required to reveal module-specific directions.</p>
    <p class="meta-line">Generated at: ${new Date().toLocaleString()}</p>
  </header>
  ${sections.join("")}
  <script>
    const ANSWERS = ${answersJson};
    document.addEventListener("click", function(e){
      if (!e.target.classList.contains("answer-btn")) return;
      const key = e.target.getAttribute("data-key");
      const input = document.getElementById("q_" + key);
      const err = document.getElementById("err_" + key);
      const instr = document.getElementById("instr_" + key);
      if (!input || !err || !instr) return;
      const expected = (ANSWERS[key] || "").trim().toLowerCase();
      const actual = (input.value || "").trim().toLowerCase();
      if (!expected) {
        instr.classList.remove("hidden");
        err.textContent = "";
        return;
      }
      if (actual === expected) {
        instr.classList.remove("hidden");
        err.textContent = "";
      } else {
        err.textContent = "Incorrect answer. Try again.";
      }
    });
  </script>
</body>
</html>`;

        return html;
    }

    function enterAstronautMode() {
        const panel = $("missionSetupPanel");
        const inner = $("missionSetupInner");
        const showBtn = $("showSetupBtn");
        const unlockBtn = $("unlockBtn");
        const passInput = $("facilitatorPassword");
        const lockOverlay = $("setupLockOverlay");
        const generateManualsBtn = $("generateManualsBtn");

        // Completely hide the Mission Setup section in Astronaut Mode
        if (panel) {
            panel.classList.add("collapsed");
            panel.style.display = "none";
        }
        if (inner) inner.style.display = "none";

        // Hide facilitator-only buttons in the top bar for Astronaut Mode
        if (showBtn) {
            showBtn.style.display = "none";
        }
        if (generateManualsBtn) {
            generateManualsBtn.style.display = "none";
        }

        // Lock out password controls just in case
        if (unlockBtn) unlockBtn.disabled = true;
        if (passInput) {
            passInput.value = "";
            passInput.disabled = true;
        }
        if (lockOverlay) lockOverlay.classList.add("hidden");
    }

    function loadMissionFromUrl() {
        const hash = window.location.hash || "";
        const prefix = "#mission=";
        if (!hash.startsWith(prefix)) return false;

        try {
            const encoded = hash.substring(prefix.length);
            // Reverse the encodeURIComponent from generateAstronautLink
            const json = decodeURIComponent(encoded);
            const conf = JSON.parse(json);

            currentConfig = conf;
            isAstronautMode = true;
            applyConfigToState(conf);
            enterAstronautMode();
            applyAstronautPanelTitles(conf);
            return true;
        } catch (e) {
            console.error("Failed to load mission from URL", e);
            return false;
        }
    }

    function generateAstronautLink() {
        // Always read the latest facilitator config so the link
        // reflects the current mission setup.
        const conf = readFacilitatorConfig();
        currentConfig = conf;

        try {
            const json = JSON.stringify(conf);
            // Use URL-safe encoding instead of btoa (handles Unicode)
            const encoded = encodeURIComponent(json);

            const baseUrl = window.location.origin + window.location.pathname;
            const link = baseUrl + "#mission=" + encoded;

            const output = $("astronautLinkOutput");
            if (output) {
                output.value = link;
                output.focus();
                output.select();
            } else {
                alert(link);
            }
        } catch (e) {
            console.error("Failed to generate astronaut link", e);
            alert("Could not generate astronaut link.");
        }
    }

    function emailAstronautLink() {
        const output = $("astronautLinkOutput");
        if (!output || !output.value) {
            alert("Generate the astronaut link first.");
            return;
        }

        const link = output.value;

        const subject = encodeURIComponent("OFFICIAL ASTRONAUT ACCEPTANCE NOTICE – Mission ARGONAUT-27");

        const bodyLines = [
            "SOM SPACE COMMAND",
            "Interstellar Operations Directorate",
            "Mission Recruitment Division",
            "",
            "OFFICIAL ASTRONAUT ACCEPTANCE NOTICE",
            "",
            "Candidate ID: SS-74219-B",
            "Date: December 8, 2025",
            "Classification: Cleared for Release",
            "",
            "Dear Candidate,",
            "",
            "Congratulations! After a rigorous review of your psychological profile, technical aptitude, reaction-time assessments, and your surprisingly graceful performance during the Zero-Gravity Beverage Handling Simulation (ZGBHS-04), we are thrilled to inform you that you have been officially selected as an Astronaut Trainee for SOM SPACE Mission ARGONAUT-27.",
            "",
            "To initiate your training and begin Mission ARGONAUT-27, please click the link below:",
            "",
            '👉 To begin your mission, click here: ' + link,
            "",
            "If the link above does not appear clickable, paste this address into your browser:",
            link,
            "",
            "— Mission Control"
        ];

        const body = encodeURIComponent(bodyLines.join("\n"));

        window.location.href = "mailto:?subject=" + subject + "&body=" + body;
    }

    function handleGenerateManuals() {
        const conf = readFacilitatorConfig();
        currentConfig = conf;
        applyConfigToState(conf);

        const manualHTML = buildManualHTML(conf);
        const blob = new Blob([manualHTML], { type: "text/html" });
        const url = URL.createObjectURL(blob);

        // Open manuals in a new window/tab
        window.open(url, "_blank");

        // Update the "Download Latest Manuals" link next to the button
        const link = $("downloadManualLink");
        if (link) {
            link.href = url;
            link.classList.remove("hidden");
        }

        // Optional: snapshot of the console HTML if you want to use it later
        const consoleHtml = "<!DOCTYPE html>\n" + document.documentElement.outerHTML;
        const consoleBlob = new Blob([consoleHtml], { type: "text/html" });
        const consoleUrl = URL.createObjectURL(consoleBlob);

        // NOTE: We no longer collapse or blackout the Mission Setup panel here.
        // Facilitator UI stays open and unchanged.
    }

    function resetModulesUI() {
        $("alphaStatus").textContent = "Awaiting input…";
        $("betaStatus").textContent = "Awaiting input…";
        $("gammaStatus").textContent = "Awaiting input…";
        $("cosmic1Status").textContent = "Awaiting sequence…";
        $("cosmic2Status").textContent = "Awaiting sequence…";
        $("thruster1Status").textContent = "Awaiting calibration…";
        $("thruster2Status").textContent = "Awaiting calibration…";
        $("freq1Status").textContent = "Awaiting frequencies…";
        $("freq2Status").textContent = "Awaiting frequencies…";
        $("lsStatus").textContent = "Awaiting configuration…";
        $("overrideStatus").textContent = "Awaiting override…";

        [
            "alphaStatus",
            "betaStatus",
            "gammaStatus",
            "cosmic1Status",
            "cosmic2Status",
            "thruster1Status",
            "thruster2Status",
            "freq1Status",
            "freq2Status",
            "lsStatus",
            "overrideStatus"
        ].forEach((id) => {
            const el = $(id);
            el.classList.remove("success", "fail");
        });

        buildWireModule("alphaWiresContainer", "alpha");
        buildWireModule("betaWiresContainer", "beta");
        buildWireModule("gammaWiresContainer", "gamma");
        buildCosmicDisplay("cosmic1Display", "c1");
        buildCosmicDisplay("cosmic2Display", "c2");

        $("thruster1Slider").value = "0";
        $("thruster1Value").textContent = "0%";
        $("thruster2Slider").value = "0";
        $("thruster2Value").textContent = "0%";

        $("freq1Input1").value = "";
        $("freq1Input2").value = "";
        $("freq1Input3").value = "";
        $("freq2Input1").value = "";
        $("freq2Input2").value = "";
        $("freq2Input3").value = "";

        $("lsO2Toggle").checked = false;
        $("lsCO2Toggle").checked = false;
        $("lsTempToggle").checked = false;
        $("lsModeSelect").value = "Active";

        overrideBuffer = "";
        const display = $("overrideDisplay");
        if (display) display.textContent = "----";
    }

    function handleMayday() {
        playSound("maydayAlarmSound");
        if (missionLocked) return;
        missionLocked = true;
        setMissionStatus(true);
        startTimer();

        $("setupLockOverlay").classList.remove("hidden");
        $("facilitatorPassword").disabled = true;
        $("unlockBtn").disabled = true;
    }

    function handleReset() {
        missionLocked = false;
        setMissionStatus(false);
        stopTimer();

        let minutes;

        // Prefer the mission time from the locked config (works in astronaut mode too)
        if (currentConfig && typeof currentConfig.missionMinutes === "number") {
            minutes = currentConfig.missionMinutes;
        } else {
            // Fallback: read from the input (facilitator mode before anything is locked)
            const inputEl = $("missionMinutes");
            const raw = inputEl ? parseInt(inputEl.value, 10) : NaN;

            if (!isNaN(raw) && raw > 0) {
                minutes = raw;
            } else {
                minutes = 15; // final safety fallback
            }
        }

        timeRemaining = minutes * 60;
        updateTimerDisplay();

        // Keep the input in sync with the actual mission time
        const minutesInput = $("missionMinutes");
        if (minutesInput) {
            minutesInput.value = String(minutes);
        }

        $("setupLockOverlay").classList.add("hidden");

        if (!isAstronautMode) {
            setupUnlocked = false;
            $("facilitatorPassword").disabled = false;
            $("unlockBtn").disabled = false;
            $("facilitatorPassword").value = "";
            $("passwordError").textContent = "";

            $("setupBody").classList.add("hidden");
            $("missionSetupInner").style.display = "none";
            $("missionSetupPanel").classList.add("collapsed");
            $("showSetupBtn").textContent = "Show Setup ▾";
        }

        resetModulesUI();
    }

    function handleUnlock() {
        if (missionLocked || isAstronautMode) return;
        const input = $("facilitatorPassword");
        const err = $("passwordError");
        const val = (input.value || "").trim().toLowerCase();
        if (!val) {
            err.textContent = "Enter a password.";
            return;
        }
        if (!VALID_PASSWORDS.includes(val)) {
            err.textContent = "Invalid password.";
            return;
        }
        err.textContent = "";
        setupUnlocked = true;
        $("setupBody").classList.remove("hidden");
    }

    function handleShowSetupToggle() {
        if (isAstronautMode) return;
        const panel = $("missionSetupPanel");
        const inner = $("missionSetupInner");
        const btn = $("showSetupBtn");
        const isCollapsed = panel.classList.contains("collapsed");
        if (isCollapsed) {
            panel.classList.remove("collapsed");
            inner.style.display = "block";
            btn.textContent = "Hide Setup ▴";

            if (missionLocked) {
                $("setupLockOverlay").classList.remove("hidden");
                $("setupBody").classList.add("hidden");
            } else {
                $("setupLockOverlay").classList.add("hidden");
                $("setupBody").classList.add("hidden");
                setupUnlocked = false;
                $("facilitatorPassword").value = "";
                $("passwordError").textContent = "";
            }
        } else {
            panel.classList.add("collapsed");
            inner.style.display = "none";
            btn.textContent = "Show Setup ▾";
        }
    }

    function handleApplySetup() {
    const conf = readFacilitatorConfig();
    currentConfig = conf;
    applyConfigToState(conf);
    // applyAstronautPanelTitles(conf); // optional; applyConfigToState already handles titles
    resetModulesUI();

    const statusEl = $("applySetupStatus");
    if (statusEl) {
        statusEl.textContent = "✔ Specs applied to console";
        statusEl.classList.add("applied");
    }
}

    function initEventListeners() {
        $("showSetupBtn").addEventListener("click", handleShowSetupToggle);
        $("unlockBtn").addEventListener("click", handleUnlock);
        $("generateManualsBtn").addEventListener("click", handleGenerateManuals);
        $("maydayBtn").addEventListener("click", handleMayday);
        $("resetBtn").addEventListener("click", handleReset);
        $("applySetupBtn").addEventListener("click", handleApplySetup);

        const genLinkBtn = $("generateAstronautLinkBtn");
        if (genLinkBtn) {
            genLinkBtn.addEventListener("click", generateAstronautLink);
        }

        const emailBtn = $("emailAstronautLinkBtn");
        if (emailBtn) {
            emailBtn.addEventListener("click", emailAstronautLink);
        }

        const setupInner = $("missionSetupInner");
        if (setupInner) {
            setupInner.addEventListener("input", function () {
                const statusEl = $("applySetupStatus");
                if (statusEl) {
                    statusEl.textContent = "";
                    statusEl.classList.remove("applied");
                }
            });
        }
    }

    function init() {
        populateWireColorSelects();
        initWireAutoColorControls();
        initManualInstructionToggles();
        populateSymbolSelects();
        initThrusters();
        initFrequency();
        initLifeSupport();
        initOverride();
        initDummyTelemetry();
        initEventListeners();

        const hasMission = loadMissionFromUrl();
        if (!hasMission) {
            const initialConf = readFacilitatorConfig();
            currentConfig = initialConf;
            applyConfigToState(initialConf);
        }
        resetModulesUI();
        setMissionStatus(false);
        updateTimerDisplay();
    }

    document.addEventListener("DOMContentLoaded", init);
})();
